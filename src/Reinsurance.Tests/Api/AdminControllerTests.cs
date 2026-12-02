using System;
using System.Net;
using System.Net.Http;
using System.Threading;
using System.Web.Http;
using NUnit.Framework;
using Reinsurance.Api.Controllers;
using Reinsurance.Api.Infrastructure;

namespace Reinsurance.Tests.Api
{
    [TestFixture]
    [Category("Unit")]
    public class AdminControllerTests
    {
        private const string ValidKey = "correct-horse-battery-staple";

        private sealed class RecordingAdminController : AdminController
        {
            public int ReseedCount;

            public RecordingAdminController(AdminKeyGuard guard) : base(guard)
            {
            }

            protected override string ReseedDatabase()
            {
                ReseedCount++;
                return "reseeded";
            }
        }

        private static RecordingAdminController Controller(string configuredKey)
        {
            return new RecordingAdminController(new AdminKeyGuard(() => configuredKey, () => DateTime.UtcNow));
        }

        private static HttpResponseMessage Reseed(AdminController controller, string presentedKey)
        {
            var request = new HttpRequestMessage(HttpMethod.Post, "http://localhost/api/admin/reseed");
            request.SetConfiguration(new HttpConfiguration());
            if (presentedKey != null)
                request.Headers.Add("X-Admin-Key", presentedKey);
            controller.Request = request;
            controller.Configuration = request.GetConfiguration();
            return controller.Reseed().ExecuteAsync(CancellationToken.None).GetAwaiter().GetResult();
        }

        [Test]
        public void DefaultDevAdminKeyIsRefusedWhenNoKeyIsConfigured()
        {
            var controller = Controller(null);

            Assert.That(Reseed(controller, "dev-admin").StatusCode, Is.EqualTo(HttpStatusCode.ServiceUnavailable));
            Assert.That(Reseed(controller, null).StatusCode, Is.EqualTo(HttpStatusCode.ServiceUnavailable));
            Assert.That(controller.ReseedCount, Is.EqualTo(0));
        }

        [Test]
        public void ConfiguringDevAdminAsTheKeyStillDisablesReseed()
        {
            var controller = Controller("dev-admin");

            Assert.That(Reseed(controller, "dev-admin").StatusCode, Is.EqualTo(HttpStatusCode.ServiceUnavailable));
            Assert.That(controller.ReseedCount, Is.EqualTo(0));
        }

        [Test]
        public void MissingOrWrongKeyIsUnauthorized()
        {
            var controller = Controller(ValidKey);

            Assert.That(Reseed(controller, null).StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));
            Assert.That(Reseed(controller, "dev-admin").StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));
            Assert.That(controller.ReseedCount, Is.EqualTo(0));
        }

        [Test]
        public void ConfiguredKeyReseeds()
        {
            var controller = Controller(ValidKey);

            var response = Reseed(controller, ValidKey);

            Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.OK));
            Assert.That(response.Content.ReadAsStringAsync().GetAwaiter().GetResult(), Does.Contain("reseeded"));
            Assert.That(controller.ReseedCount, Is.EqualTo(1));
        }

        [Test]
        public void RepeatedWrongKeysAreThrottledWithRetryAfter()
        {
            var controller = Controller(ValidKey);
            for (var i = 0; i < AdminKeyGuard.MaxFailedAttempts; i++)
                Assert.That(Reseed(controller, "guess-" + i).StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));

            var response = Reseed(controller, ValidKey);

            Assert.That((int)response.StatusCode, Is.EqualTo(429));
            Assert.That(response.Headers.RetryAfter.Delta, Is.GreaterThan(TimeSpan.Zero));
            Assert.That(controller.ReseedCount, Is.EqualTo(0));
        }
    }
}
