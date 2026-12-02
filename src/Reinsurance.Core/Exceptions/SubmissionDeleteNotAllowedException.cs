using System;
using Reinsurance.Core.Domain.Submissions;

namespace Reinsurance.Core.Exceptions
{
    public sealed class SubmissionDeleteNotAllowedException : Exception
    {
        public SubmissionDeleteNotAllowedException(SubmissionStatus current)
            : base(string.Format("Submission cannot be deleted while it is {0}.", current))
        {
        }
    }
}
