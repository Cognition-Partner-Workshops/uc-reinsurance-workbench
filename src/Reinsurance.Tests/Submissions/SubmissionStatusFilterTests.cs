using NUnit.Framework;
using Reinsurance.Core.Domain.Submissions;
using Reinsurance.Services.Submissions.Models;

namespace Reinsurance.Tests.Submissions
{
    [TestFixture]
    public class SubmissionStatusFilterTests
    {
        [TestCase("InReview", SubmissionStatus.InReview)]
        [TestCase("quoted", SubmissionStatus.Quoted)]
        [TestCase(" BOUND ", SubmissionStatus.Bound)]
        [TestCase("0", SubmissionStatus.Received)]
        [TestCase("5", SubmissionStatus.Withdrawn)]
        [Category("Unit")]
        public void ParsesNamesAndNumbers(string value, SubmissionStatus expected)
        {
            SubmissionStatus? status;

            Assert.That(SubmissionStatusFilter.TryParse(value, out status), Is.True);
            Assert.That(status, Is.EqualTo(expected));
        }

        [TestCase(null)]
        [TestCase("")]
        [TestCase("  ")]
        [Category("Unit")]
        public void BlankMeansNoFilter(string value)
        {
            SubmissionStatus? status;

            Assert.That(SubmissionStatusFilter.TryParse(value, out status), Is.True);
            Assert.That(status, Is.Null);
        }

        [TestCase("Pending")]
        [TestCase("99")]
        [TestCase("-1")]
        [TestCase("1,2")]
        [TestCase("In Review")]
        [Category("Unit")]
        public void RejectsUnknownValues(string value)
        {
            SubmissionStatus? status;

            Assert.That(SubmissionStatusFilter.TryParse(value, out status), Is.False);
            Assert.That(status, Is.Null);
        }
    }
}
