using System;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Text;

namespace Reinsurance.Api.Security
{
    public static class ApiRoles
    {
        public const string Viewer = "viewer";
        public const string Underwriter = "underwriter";

        public static bool IsKnown(string role)
        {
            return role == Viewer || role == Underwriter;
        }
    }

    public sealed class ApiUser
    {
        public ApiUser(string name, string role)
        {
            Name = name;
            Role = role;
        }

        public string Name { get; }
        public string Role { get; }
    }

    /// <summary>
    /// Bearer tokens accepted by the API, loaded from REINSURANCE_API_TOKENS as
    /// "name:role:token" entries separated by ';'. With no valid entry every
    /// protected request is rejected.
    /// </summary>
    public sealed class ApiTokenStore
    {
        public const string EnvironmentVariable = "REINSURANCE_API_TOKENS";
        public const int MinimumTokenLength = 24;

        private static readonly Lazy<ApiTokenStore> FromEnvironmentStore =
            new Lazy<ApiTokenStore>(() => Parse(Environment.GetEnvironmentVariable(EnvironmentVariable)));

        private readonly List<KeyValuePair<byte[], ApiUser>> _entries;

        private ApiTokenStore(List<KeyValuePair<byte[], ApiUser>> entries)
        {
            _entries = entries;
        }

        public static ApiTokenStore FromEnvironment
        {
            get { return FromEnvironmentStore.Value; }
        }

        public int Count
        {
            get { return _entries.Count; }
        }

        public static ApiTokenStore Parse(string configuration)
        {
            var entries = new List<KeyValuePair<byte[], ApiUser>>();
            foreach (var raw in (configuration ?? string.Empty).Split(new[] { ';' }, StringSplitOptions.RemoveEmptyEntries))
            {
                var parts = raw.Trim().Split(new[] { ':' }, 3);
                if (parts.Length != 3) continue;
                var name = parts[0].Trim();
                var role = parts[1].Trim().ToLowerInvariant();
                var token = parts[2].Trim();
                if (name.Length == 0 || !ApiRoles.IsKnown(role) || token.Length < MinimumTokenLength) continue;
                entries.Add(new KeyValuePair<byte[], ApiUser>(Hash(token), new ApiUser(name, role)));
            }
            return new ApiTokenStore(entries);
        }

        public ApiUser Authenticate(string token)
        {
            if (string.IsNullOrEmpty(token)) return null;
            var candidate = Hash(token);
            ApiUser match = null;
            foreach (var entry in _entries)
            {
                if (FixedTimeEquals(entry.Key, candidate) && match == null)
                    match = entry.Value;
            }
            return match;
        }

        private static byte[] Hash(string token)
        {
            using (var sha = SHA256.Create())
                return sha.ComputeHash(Encoding.UTF8.GetBytes(token));
        }

        private static bool FixedTimeEquals(byte[] left, byte[] right)
        {
            var difference = left.Length ^ right.Length;
            for (var i = 0; i < left.Length && i < right.Length; i++)
                difference |= left[i] ^ right[i];
            return difference == 0;
        }
    }
}
