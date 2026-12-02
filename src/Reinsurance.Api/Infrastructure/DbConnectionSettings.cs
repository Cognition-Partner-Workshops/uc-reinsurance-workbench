using System;
using System.Data.SqlClient;

namespace Reinsurance.Api.Infrastructure
{
    /// <summary>
    /// Builds the runtime connection string. The password is never stored in the repository;
    /// it is supplied through the REINSURANCE_DB_PASSWORD environment variable.
    /// </summary>
    public static class DbConnectionSettings
    {
        public const string PasswordVariable = "REINSURANCE_DB_PASSWORD";

        public static string Resolve(string baseConnectionString, string password)
        {
            var builder = new SqlConnectionStringBuilder(baseConnectionString);
            if (!string.IsNullOrEmpty(password)) builder.Password = password;
            if (builder.IntegratedSecurity) return builder.ConnectionString;
            if (string.IsNullOrEmpty(builder.Password))
                throw new InvalidOperationException(
                    "No database password is configured. Set " + PasswordVariable +
                    " (tools/db-up.ps1 and tools/init-env.sh generate one in .env).");
            if (string.Equals(builder.UserID, "sa", StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException(
                    "The API must not connect as 'sa'. Use the least-privilege 'reinsurance_app' login.");
            return builder.ConnectionString;
        }
    }
}
