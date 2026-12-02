using System;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Security.Principal;
using System.Threading;
using System.Web;
using System.Web.Http;
using System.Web.Http.Controllers;
using System.Web.Http.Filters;

namespace Reinsurance.Api.Security
{
    /// <summary>
    /// Requires a valid bearer token on every action not marked [AllowAnonymous],
    /// and the underwriter role on anything other than GET/HEAD.
    /// </summary>
    public sealed class ApiAuthorizeAttribute : AuthorizationFilterAttribute
    {
        private readonly ApiTokenStore _tokens;

        public ApiAuthorizeAttribute() : this(null)
        {
        }

        public ApiAuthorizeAttribute(ApiTokenStore tokens)
        {
            _tokens = tokens;
        }

        public override void OnAuthorization(HttpActionContext actionContext)
        {
            if (AllowsAnonymous(actionContext)) return;

            var request = actionContext.Request;
            var user = (_tokens ?? ApiTokenStore.FromEnvironment).Authenticate(BearerToken(request));
            if (user == null)
            {
                var response = Reject(request, HttpStatusCode.Unauthorized, "Unauthorized", "A valid access token is required.");
                response.Headers.WwwAuthenticate.Add(new AuthenticationHeaderValue("Bearer"));
                actionContext.Response = response;
                return;
            }

            var principal = new GenericPrincipal(new GenericIdentity(user.Name, "Bearer"), new[] { user.Role });
            actionContext.RequestContext.Principal = principal;
            Thread.CurrentPrincipal = principal;
            if (HttpContext.Current != null) HttpContext.Current.User = principal;

            var readOnly = request.Method == HttpMethod.Get || request.Method == HttpMethod.Head;
            if (!readOnly && user.Role != ApiRoles.Underwriter)
                actionContext.Response = Reject(request, HttpStatusCode.Forbidden, "Forbidden", "The underwriter role is required for this operation.");
        }

        private static bool AllowsAnonymous(HttpActionContext actionContext)
        {
            return actionContext.ActionDescriptor.GetCustomAttributes<AllowAnonymousAttribute>().Any()
                || actionContext.ControllerContext.ControllerDescriptor.GetCustomAttributes<AllowAnonymousAttribute>().Any();
        }

        private static string BearerToken(HttpRequestMessage request)
        {
            var header = request.Headers.Authorization;
            if (header == null || !string.Equals(header.Scheme, "Bearer", StringComparison.OrdinalIgnoreCase)) return null;
            return header.Parameter;
        }

        private static HttpResponseMessage Reject(HttpRequestMessage request, HttpStatusCode status, string title, string detail)
        {
            return request.CreateResponse(status, new { title, detail });
        }
    }
}
