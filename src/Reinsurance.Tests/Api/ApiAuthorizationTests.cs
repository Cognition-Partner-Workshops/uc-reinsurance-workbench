using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Reflection;
using System.Text;
using System.Web.Http;
using System.Web.Http.Dispatcher;
using NUnit.Framework;
using Reinsurance.Api;
using Reinsurance.Api.Controllers;
using Reinsurance.Api.Security;

namespace Reinsurance.Tests.Api
{
    public class ProtectedProbeController : ApiController
    {
        public IHttpActionResult Get()
        {
            return Ok(User.Identity.Name + "|" + User.IsInRole(ApiRoles.Underwriter));
        }

        public IHttpActionResult Post()
        {
            return Ok("written");
        }
    }

    [AllowAnonymous]
    public class OpenProbeController : ApiController
    {
        public IHttpActionResult Get()
        {
            return Ok("open");
        }
    }

    [TestFixture]
    [Category("Unit")]
    public class ApiAuthorizationTests
    {
        private const string ViewerToken = "viewer-token-0123456789abcdef";
        private const string UnderwriterToken = "underwriter-token-0123456789abcdef";

        private HttpServer _server;
        private HttpClient _client;

        [SetUp]
        public void SetUp()
        {
            var config = new HttpConfiguration();
            config.Services.Replace(typeof(IHttpControllerTypeResolver), new ProbeControllerTypeResolver());
            config.Routes.MapHttpRoute("Probe", "api/{controller}");
            config.Filters.Add(new ApiAuthorizeAttribute(ApiTokenStore.Parse(
                "vera:viewer:" + ViewerToken + ";tomas:underwriter:" + UnderwriterToken)));
            _server = new HttpServer(config);
            _client = new HttpClient(_server) { BaseAddress = new Uri("http://localhost") };
        }

        [TearDown]
        public void TearDown()
        {
            _client.Dispose();
            _server.Dispose();
        }

        [Test]
        public void RequestWithoutTokenIsUnauthorized()
        {
            var response = Send(HttpMethod.Get, "/api/protectedprobe", null);

            Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));
            Assert.That(response.Headers.WwwAuthenticate.Single().Scheme, Is.EqualTo("Bearer"));
        }

        [TestCase("Bearer", "not-a-configured-token-0123456789")]
        [TestCase("Bearer", "")]
        [TestCase("Basic", UnderwriterToken)]
        public void RequestWithInvalidCredentialsIsUnauthorized(string scheme, string parameter)
        {
            var request = new HttpRequestMessage(HttpMethod.Post, "/api/protectedprobe");
            request.Headers.Authorization = new AuthenticationHeaderValue(scheme, parameter);

            var response = _client.SendAsync(request).GetAwaiter().GetResult();

            Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));
        }

        [Test]
        public void ViewerCanReadAndIsIdentified()
        {
            var response = Send(HttpMethod.Get, "/api/protectedprobe", ViewerToken);

            Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.OK));
            Assert.That(Body(response), Does.Contain("vera|False"));
        }

        [Test]
        public void ViewerCannotWrite()
        {
            var response = Send(HttpMethod.Post, "/api/protectedprobe", ViewerToken);

            Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.Forbidden));
            Assert.That(Body(response), Does.Not.Contain("written"));
        }

        [Test]
        public void UnderwriterCanReadAndWrite()
        {
            Assert.That(Body(Send(HttpMethod.Get, "/api/protectedprobe", UnderwriterToken)), Does.Contain("tomas|True"));
            var response = Send(HttpMethod.Post, "/api/protectedprobe", UnderwriterToken);

            Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.OK));
            Assert.That(Body(response), Does.Contain("written"));
        }

        [Test]
        public void AllowAnonymousControllerNeedsNoToken()
        {
            var response = Send(HttpMethod.Get, "/api/openprobe", null);

            Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.OK));
        }

        [Test]
        public void EmptyConfigurationRejectsEveryToken()
        {
            var store = ApiTokenStore.Parse(null);

            Assert.That(store.Count, Is.EqualTo(0));
            Assert.That(store.Authenticate(UnderwriterToken), Is.Null);
            Assert.That(store.Authenticate(string.Empty), Is.Null);
        }

        [TestCase("tomas:underwriter:short")]
        [TestCase("tomas:admin:" + UnderwriterToken)]
        [TestCase(":underwriter:" + UnderwriterToken)]
        [TestCase(UnderwriterToken)]
        public void MalformedOrWeakEntriesAreIgnored(string configuration)
        {
            Assert.That(ApiTokenStore.Parse(configuration).Count, Is.EqualTo(0));
        }

        [Test]
        public void ApiRegistersTheAuthorizationFilterGlobally()
        {
            var config = new HttpConfiguration();

            WebApiConfig.Register(config);

            Assert.That(config.Filters.Select(x => x.Instance), Has.Some.InstanceOf<ApiAuthorizeAttribute>());
        }

        [Test]
        public void OnlyHealthControllerAllowsAnonymousAccess()
        {
            var anonymous = typeof(WebApiConfig).Assembly.GetTypes()
                .Where(x => typeof(ApiController).IsAssignableFrom(x) && !x.IsAbstract)
                .Where(x => x.GetCustomAttributes<AllowAnonymousAttribute>(true).Any()
                    || x.GetMethods().Any(m => m.GetCustomAttributes<AllowAnonymousAttribute>(true).Any()))
                .ToList();

            Assert.That(anonymous, Is.EqualTo(new[] { typeof(HealthController) }));
        }

        private HttpResponseMessage Send(HttpMethod method, string path, string token)
        {
            var request = new HttpRequestMessage(method, path);
            if (method != HttpMethod.Get)
                request.Content = new StringContent("{}", Encoding.UTF8, "application/json");
            if (token != null)
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            return _client.SendAsync(request).GetAwaiter().GetResult();
        }

        private static string Body(HttpResponseMessage response)
        {
            return response.Content.ReadAsStringAsync().GetAwaiter().GetResult();
        }

        private sealed class ProbeControllerTypeResolver : IHttpControllerTypeResolver
        {
            public ICollection<Type> GetControllerTypes(IAssembliesResolver assembliesResolver)
            {
                return new[] { typeof(ProtectedProbeController), typeof(OpenProbeController) };
            }
        }
    }
}
