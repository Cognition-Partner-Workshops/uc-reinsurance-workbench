using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Security.Cryptography;
using System.Text;

namespace Reinsurance.Api.Infrastructure
{
    public enum AdminKeyResult
    {
        Authorized,
        NotConfigured,
        Rejected,
        Throttled
    }

    /// <summary>
    /// Guards admin operations with the REINSURANCE_ADMIN_KEY secret. There is no default key:
    /// when the variable is unset or too short every request is refused.
    /// </summary>
    public sealed class AdminKeyGuard
    {
        public const string KeyVariable = "REINSURANCE_ADMIN_KEY";
        public const int MinimumKeyLength = 16;
        public const int MaxFailedAttempts = 5;
        public static readonly TimeSpan LockoutWindow = TimeSpan.FromMinutes(15);
        private const int MaxTrackedClients = 10000;

        public static readonly AdminKeyGuard Default = new AdminKeyGuard(
            () => Environment.GetEnvironmentVariable(KeyVariable),
            () => DateTime.UtcNow);

        private readonly Func<string> _configuredKey;
        private readonly Func<DateTime> _utcNow;
        private readonly Dictionary<string, List<DateTime>> _failures = new Dictionary<string, List<DateTime>>();
        private readonly object _sync = new object();

        public AdminKeyGuard(Func<string> configuredKey, Func<DateTime> utcNow)
        {
            _configuredKey = configuredKey;
            _utcNow = utcNow;
        }

        public AdminKeyResult Check(string presentedKey, string clientId, out TimeSpan retryAfter)
        {
            retryAfter = TimeSpan.Zero;
            var expectedKey = _configuredKey();
            if (string.IsNullOrWhiteSpace(expectedKey) || expectedKey.Length < MinimumKeyLength)
                return AdminKeyResult.NotConfigured;

            var client = clientId ?? string.Empty;
            var now = _utcNow();
            lock (_sync)
            {
                List<DateTime> attempts;
                if (_failures.TryGetValue(client, out attempts))
                {
                    var sinceLastFailure = now - attempts[attempts.Count - 1];
                    if (attempts.Count >= MaxFailedAttempts && sinceLastFailure < LockoutWindow)
                    {
                        retryAfter = LockoutWindow - sinceLastFailure;
                        return AdminKeyResult.Throttled;
                    }
                    attempts.RemoveAll(at => now - at >= LockoutWindow);
                    if (attempts.Count == 0)
                        _failures.Remove(client);
                }

                if (FixedTimeEquals(presentedKey ?? string.Empty, expectedKey))
                {
                    _failures.Remove(client);
                    return AdminKeyResult.Authorized;
                }

                if (!_failures.TryGetValue(client, out attempts))
                {
                    if (_failures.Count >= MaxTrackedClients)
                        Prune(now);
                    attempts = new List<DateTime>();
                    _failures[client] = attempts;
                }
                attempts.Add(now);
                return AdminKeyResult.Rejected;
            }
        }

        private void Prune(DateTime now)
        {
            foreach (var stale in _failures.Where(entry => entry.Value.All(at => now - at >= LockoutWindow)).Select(entry => entry.Key).ToList())
                _failures.Remove(stale);
            if (_failures.Count >= MaxTrackedClients)
                _failures.Remove(_failures.OrderBy(entry => entry.Value[entry.Value.Count - 1]).First().Key);
        }

        // Hashing first gives equal-length inputs, so timing does not depend on the key or its length.
        [MethodImpl(MethodImplOptions.NoInlining | MethodImplOptions.NoOptimization)]
        public static bool FixedTimeEquals(string left, string right)
        {
            using (var sha = SHA256.Create())
            {
                var leftHash = sha.ComputeHash(Encoding.UTF8.GetBytes(left));
                var rightHash = sha.ComputeHash(Encoding.UTF8.GetBytes(right));
                var difference = 0;
                for (var i = 0; i < leftHash.Length; i++)
                    difference |= leftHash[i] ^ rightHash[i];
                return difference == 0;
            }
        }
    }
}
