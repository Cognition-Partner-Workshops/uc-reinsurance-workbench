using System;
using NUnit.Framework;
using Reinsurance.Core.Domain.Pricing;
using Reinsurance.Core.Domain.Submissions;
using Reinsurance.Core.Domain.Treaties;
using Reinsurance.Services.Exposure;
using Reinsurance.Services.Submissions;
using Reinsurance.Tests.Fakes;

namespace Reinsurance.Tests.Incidents
{
    /// <summary>
    /// Regression coverage for the quoted-submission decline transition incident
    /// (docs/incidents/decline-transition-rca.md).
    /// </summary>
    [TestFixture]
    [Category("PlantedIncident")]
    public class DeclineTransitionIncidentTests
    {
        [Test]
        public void DecliningQuotedSubmissionWithoutPricingTransitionsToDeclined()
        {
            var entity = new Submission { Id = 1, Status = SubmissionStatus.Quoted };
            var service = new SubmissionService(
                new FakeRepository<Submission>(new[] { entity }),
                new EmptyExposureService(),
                new FakeRepository<PricingResult>());

            var result = service.Transition(1, SubmissionStatus.Declined);

            Assert.That(result.Status, Is.EqualTo(SubmissionStatus.Declined));
            Assert.That(entity.Status, Is.EqualTo(SubmissionStatus.Declined));
            Assert.That(entity.Notes, Does.Contain("no quote on file"));
        }

        [Test]
        [Category("Unit")]
        public void DecliningQuotedSubmissionWithPricingRecordsLastQuoteDate()
        {
            var layer = new TreatyLayer { Id = 7 };
            var treaty = new Treaty { Id = 3 };
            treaty.Layers.Add(layer);
            var entity = new Submission { Id = 1, Status = SubmissionStatus.Quoted };
            entity.Treaties.Add(treaty);
            var service = new SubmissionService(
                new FakeRepository<Submission>(new[] { entity }),
                new EmptyExposureService(),
                new FakeRepository<PricingResult>(new[]
                {
                    new PricingResult { Id = 1, TreatyLayerId = 7, CalculatedOn = new DateTime(2026, 3, 1) },
                    new PricingResult { Id = 2, TreatyLayerId = 7, CalculatedOn = new DateTime(2026, 4, 15) },
                    new PricingResult { Id = 3, TreatyLayerId = 99, CalculatedOn = new DateTime(2026, 6, 30) }
                }));

            Assert.That(service.Transition(1, SubmissionStatus.Declined).Status, Is.EqualTo(SubmissionStatus.Declined));
            Assert.That(entity.Notes, Does.Contain("last quote 2026-04-15"));
        }

        [Test]
        [Category("Unit")]
        public void QuotedSubmissionCanBind()
        {
            var service = new SubmissionService(
                new FakeRepository<Submission>(new[]
                {
                    new Submission { Id = 1, Status = SubmissionStatus.Quoted }
                }),
                new EmptyExposureService(),
                new FakeRepository<PricingResult>());

            Assert.That(service.Transition(1, SubmissionStatus.Bound).Status, Is.EqualTo(SubmissionStatus.Bound));
        }
    }
}
