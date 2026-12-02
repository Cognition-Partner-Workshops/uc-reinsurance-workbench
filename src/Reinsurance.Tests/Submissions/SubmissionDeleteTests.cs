using System;
using System.Linq;
using NUnit.Framework;
using Reinsurance.Core.Domain.Pricing;
using Reinsurance.Core.Domain.Submissions;
using Reinsurance.Core.Exceptions;
using Reinsurance.Services.Submissions;
using Reinsurance.Services.Submissions.Models;
using Reinsurance.Tests.Fakes;

namespace Reinsurance.Tests.Submissions
{
    [TestFixture]
    [Category("Unit")]
    public class SubmissionDeleteTests
    {
        [Test]
        public void SoftDeleteSetsDeletedAndKeepsTheRow()
        {
            var submission = new Submission { Id = 1, Status = SubmissionStatus.Received, UpdatedOnUtc = new DateTime(2026, 1, 1) };
            var repository = new FakeRepository<Submission>(new[] { submission });

            Service(repository).SoftDelete(1);

            Assert.That(submission.Deleted, Is.True);
            Assert.That(submission.UpdatedOnUtc, Is.GreaterThan(new DateTime(2026, 1, 1)));
            Assert.That(repository.Table.Count(), Is.EqualTo(1));
        }

        [Test]
        public void DeletedSubmissionIsExcludedFromSearchAndGetById()
        {
            var repository = new FakeRepository<Submission>(new[]
            {
                new Submission { Id = 1, Status = SubmissionStatus.Received },
                new Submission { Id = 2, Status = SubmissionStatus.InReview }
            });
            var service = Service(repository);

            service.SoftDelete(1);

            var result = service.Search(new SubmissionSearchQuery { PageSize = 100 });
            Assert.That(result.Select(x => x.Id), Is.EqualTo(new[] { 2 }));
            Assert.That(result.TotalCount, Is.EqualTo(1));
            Assert.That(service.GetById(1), Is.Null);
        }

        [Test]
        public void BoundSubmissionCannotBeDeleted()
        {
            var submission = new Submission { Id = 1, Status = SubmissionStatus.Bound };
            var service = Service(new FakeRepository<Submission>(new[] { submission }));

            Assert.Throws<SubmissionDeleteNotAllowedException>(() => service.SoftDelete(1));
            Assert.That(submission.Deleted, Is.False);
        }

        [TestCase(SubmissionStatus.Received)]
        [TestCase(SubmissionStatus.InReview)]
        [TestCase(SubmissionStatus.Quoted)]
        [TestCase(SubmissionStatus.Declined)]
        [TestCase(SubmissionStatus.Withdrawn)]
        public void NonBoundSubmissionCanBeDeleted(SubmissionStatus status)
        {
            var submission = new Submission { Id = 1, Status = status };

            Service(new FakeRepository<Submission>(new[] { submission })).SoftDelete(1);

            Assert.That(submission.Deleted, Is.True);
        }

        [Test]
        public void DeletingMissingOrAlreadyDeletedSubmissionThrowsNotFound()
        {
            var service = Service(new FakeRepository<Submission>(new[]
            {
                new Submission { Id = 1, Status = SubmissionStatus.Received, Deleted = true }
            }));

            Assert.Throws<EntityNotFoundException>(() => service.SoftDelete(1));
            Assert.Throws<EntityNotFoundException>(() => service.SoftDelete(99));
        }

        private static SubmissionService Service(FakeRepository<Submission> repository)
        {
            return new SubmissionService(repository, new EmptyExposureService(), new FakeRepository<PricingResult>());
        }
    }
}
