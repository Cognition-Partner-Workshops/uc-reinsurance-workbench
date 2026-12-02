using System;
using NUnit.Framework;
using Reinsurance.Api.Infrastructure;

namespace Reinsurance.Tests.Api
{
    [TestFixture]
    [Category("Unit")]
    public class AdminKeyGuardTests
    {
        private const string ValidKey = "correct-horse-battery-staple";
        private DateTime _now;

        [SetUp]
        public void SetUp()
        {
            _now = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        }

        private AdminKeyGuard Guard(string configuredKey)
        {
            return new AdminKeyGuard(() => configuredKey, () => _now);
        }

        private static AdminKeyResult Check(AdminKeyGuard guard, string presentedKey, string clientId = "10.0.0.1")
        {
            TimeSpan retryAfter;
            return guard.Check(presentedKey, clientId, out retryAfter);
        }

        [TestCase(null)]
        [TestCase("")]
        [TestCase("   ")]
        [TestCase("dev-admin")]
        public void UnsetOrWeakConfiguredKeyRefusesEveryRequest(string configuredKey)
        {
            var guard = Guard(configuredKey);

            Assert.That(Check(guard, "dev-admin"), Is.EqualTo(AdminKeyResult.NotConfigured));
            Assert.That(Check(guard, configuredKey), Is.EqualTo(AdminKeyResult.NotConfigured));
            Assert.That(Check(guard, null), Is.EqualTo(AdminKeyResult.NotConfigured));
        }

        [Test]
        public void MatchingKeyIsAuthorized()
        {
            Assert.That(Check(Guard(ValidKey), ValidKey), Is.EqualTo(AdminKeyResult.Authorized));
        }

        [TestCase(null)]
        [TestCase("")]
        [TestCase("dev-admin")]
        [TestCase("correct-horse-battery-stapl")]
        [TestCase("correct-horse-battery-staple ")]
        [TestCase("CORRECT-HORSE-BATTERY-STAPLE")]
        public void WrongKeyIsRejected(string presentedKey)
        {
            Assert.That(Check(Guard(ValidKey), presentedKey), Is.EqualTo(AdminKeyResult.Rejected));
        }

        [Test]
        public void RepeatedFailuresLockTheClientOutEvenWithTheRightKey()
        {
            var guard = Guard(ValidKey);
            for (var i = 0; i < AdminKeyGuard.MaxFailedAttempts; i++)
                Assert.That(Check(guard, "guess-" + i), Is.EqualTo(AdminKeyResult.Rejected));

            TimeSpan retryAfter;
            Assert.That(guard.Check(ValidKey, "10.0.0.1", out retryAfter), Is.EqualTo(AdminKeyResult.Throttled));
            Assert.That(retryAfter, Is.EqualTo(AdminKeyGuard.LockoutWindow));
        }

        [Test]
        public void LockoutIsPerClientAndExpires()
        {
            var guard = Guard(ValidKey);
            for (var i = 0; i < AdminKeyGuard.MaxFailedAttempts; i++)
                Check(guard, "guess-" + i);

            Assert.That(Check(guard, ValidKey, "10.0.0.2"), Is.EqualTo(AdminKeyResult.Authorized));

            _now = _now.Add(AdminKeyGuard.LockoutWindow);
            Assert.That(Check(guard, ValidKey), Is.EqualTo(AdminKeyResult.Authorized));
        }

        [Test]
        public void LockoutRunsFullWindowFromTheLastFailure()
        {
            var guard = Guard(ValidKey);
            for (var i = 0; i < AdminKeyGuard.MaxFailedAttempts; i++)
            {
                Assert.That(Check(guard, "guess-" + i), Is.EqualTo(AdminKeyResult.Rejected));
                _now = _now.AddMinutes(3);
            }
            var lastFailure = _now.AddMinutes(-3);

            _now = lastFailure.Add(AdminKeyGuard.LockoutWindow).AddSeconds(-1);
            TimeSpan retryAfter;
            Assert.That(guard.Check(ValidKey, "10.0.0.1", out retryAfter), Is.EqualTo(AdminKeyResult.Throttled));
            Assert.That(retryAfter, Is.EqualTo(TimeSpan.FromSeconds(1)));

            _now = lastFailure.Add(AdminKeyGuard.LockoutWindow);
            Assert.That(Check(guard, ValidKey), Is.EqualTo(AdminKeyResult.Authorized));
        }

        [Test]
        public void SuccessClearsEarlierFailures()
        {
            var guard = Guard(ValidKey);
            for (var i = 0; i < AdminKeyGuard.MaxFailedAttempts - 1; i++)
                Check(guard, "guess-" + i);
            Assert.That(Check(guard, ValidKey), Is.EqualTo(AdminKeyResult.Authorized));

            for (var i = 0; i < AdminKeyGuard.MaxFailedAttempts - 1; i++)
                Assert.That(Check(guard, "guess-" + i), Is.EqualTo(AdminKeyResult.Rejected));
            Assert.That(Check(guard, ValidKey), Is.EqualTo(AdminKeyResult.Authorized));
        }

        [Test]
        public void FixedTimeEqualsComparesWholeValue()
        {
            Assert.That(AdminKeyGuard.FixedTimeEquals("abc", "abc"), Is.True);
            Assert.That(AdminKeyGuard.FixedTimeEquals("abc", "abd"), Is.False);
            Assert.That(AdminKeyGuard.FixedTimeEquals("abc", "abcd"), Is.False);
            Assert.That(AdminKeyGuard.FixedTimeEquals("", "abc"), Is.False);
        }
    }
}
