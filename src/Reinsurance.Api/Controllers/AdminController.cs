using System;
using System.Collections.Generic;
using System.Data.Entity;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Web;
using System.Web.Http;
using Reinsurance.Api.Infrastructure;
using Reinsurance.Data;
using Reinsurance.Data.Setup;

namespace Reinsurance.Api.Controllers
{
    [RoutePrefix("api/admin")]
    public class AdminController : ApiController
    {
        private readonly AdminKeyGuard _adminKeyGuard;

        public AdminController(AdminKeyGuard adminKeyGuard)
        {
            _adminKeyGuard = adminKeyGuard;
        }

        /// <summary>
        /// Recreates the deterministic demonstration data.
        /// </summary>
        [HttpPost]
        [Route("reseed")]
        public IHttpActionResult Reseed()
        {
            var denied = Authorize();
            if (denied != null)
                return denied;
            return Ok(new { status = ReseedDatabase() });
        }

        private IHttpActionResult Authorize()
        {
            IEnumerable<string> values;
            var presentedKey = Request.Headers.TryGetValues("X-Admin-Key", out values) ? values.FirstOrDefault() : null;
            TimeSpan retryAfter;
            switch (_adminKeyGuard.Check(presentedKey, ClientAddress(), out retryAfter))
            {
                case AdminKeyResult.Authorized:
                    return null;
                case AdminKeyResult.NotConfigured:
                    return Content(HttpStatusCode.ServiceUnavailable, new { error = "Admin operations are disabled: " + AdminKeyGuard.KeyVariable + " is not configured." });
                case AdminKeyResult.Throttled:
                    var response = Request.CreateResponse((HttpStatusCode)429, new { error = "Too many failed attempts." });
                    response.Headers.RetryAfter = new RetryConditionHeaderValue(TimeSpan.FromSeconds(Math.Ceiling(retryAfter.TotalSeconds)));
                    return ResponseMessage(response);
                default:
                    return Unauthorized();
            }
        }

        // The socket address only: forwarded headers are client-controlled and would let a caller dodge the lockout.
        private string ClientAddress()
        {
            object context;
            if (Request.Properties.TryGetValue("MS_HttpContext", out context))
            {
                var httpContext = context as HttpContextBase;
                if (httpContext != null && httpContext.Request != null)
                    return httpContext.Request.UserHostAddress;
            }
            return null;
        }

        protected virtual string ReseedDatabase()
        {
            using (var context = new ReinsuranceObjectContext(WebApiApplication.ConnectionString()))
            {
                var tables = new[] { "PricingResults", "TreatyLayers", "Treaties", "ExposureRecords", "CatModelResults", "LossEvents", "Submissions", "ReferralRules", "PortfolioLimits", "Cedents", "Brokers", "Underwriters", "Perils", "Regions" };
                foreach (var table in tables)
                {
                    context.Database.ExecuteSqlCommand("DELETE FROM " + table);
                    context.Database.ExecuteSqlCommand("DBCC CHECKIDENT ('" + table + "', RESEED, 0) WITH NO_INFOMSGS");
                }
                DemoDataSeeder.Seed(context);
            }
            return "reseeded";
        }
    }
}
