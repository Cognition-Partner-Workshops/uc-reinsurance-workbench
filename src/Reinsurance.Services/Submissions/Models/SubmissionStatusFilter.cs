using System;
using System.Globalization;
using System.Linq;
using Reinsurance.Core.Domain.Submissions;

namespace Reinsurance.Services.Submissions.Models
{
    /// <summary>
    /// Parses the <c>status</c> query parameter of the submission search, accepting a status name
    /// (case-insensitive) or its numeric value.
    /// </summary>
    public static class SubmissionStatusFilter
    {
        public static string ValidValues
        {
            get { return string.Join(", ", Enum.GetNames(typeof(SubmissionStatus))); }
        }

        public static bool TryParse(string value, out SubmissionStatus? status)
        {
            status = null;
            if (string.IsNullOrWhiteSpace(value))
                return true;

            var text = value.Trim();
            int number;
            if (int.TryParse(text, NumberStyles.None, CultureInfo.InvariantCulture, out number))
            {
                if (!Enum.IsDefined(typeof(SubmissionStatus), number))
                    return false;
                status = (SubmissionStatus)number;
                return true;
            }

            var name = Enum.GetNames(typeof(SubmissionStatus))
                .FirstOrDefault(x => string.Equals(x, text, StringComparison.OrdinalIgnoreCase));
            if (name == null)
                return false;
            status = (SubmissionStatus)Enum.Parse(typeof(SubmissionStatus), name);
            return true;
        }
    }
}
