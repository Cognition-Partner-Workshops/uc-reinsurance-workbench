using System;
using System.IO;
using System.Text.RegularExpressions;
using NUnit.Framework;
using Reinsurance.Api.Infrastructure;

namespace Reinsurance.Tests.Api
{
    [TestFixture]
    public class DbConnectionSettingsTests
    {
        private const string BaseConnectionString = "Server=localhost,14330;Database=ReinsuranceWorkbench;User Id=reinsurance_app;TrustServerCertificate=True;";

        [Test]
        public void ResolveAddsPasswordFromEnvironmentValue()
        {
            var resolved = DbConnectionSettings.Resolve(BaseConnectionString, "S3cret_value");
            StringAssert.Contains("Password=S3cret_value", resolved);
            StringAssert.Contains("User ID=reinsurance_app", resolved);
        }

        [Test]
        public void ResolveFailsWhenNoPasswordIsSupplied()
        {
            Assert.Throws<InvalidOperationException>(() => DbConnectionSettings.Resolve(BaseConnectionString, null));
        }

        [Test]
        public void ResolveRejectsTheSaLogin()
        {
            var saConnectionString = "Server=localhost,14330;Database=ReinsuranceWorkbench;User Id=sa;";
            Assert.Throws<InvalidOperationException>(() => DbConnectionSettings.Resolve(saConnectionString, "S3cret_value"));
        }

        [TestCase("src/Reinsurance.Api/Web.config")]
        [TestCase("docker-compose.yml")]
        [TestCase(".env.example")]
        [TestCase("tools/db-up.ps1")]
        public void CommittedFileHasNoDatabaseCredentials(string relativePath)
        {
            var content = File.ReadAllText(Path.Combine(RepositoryRoot(), relativePath.Replace('/', Path.DirectorySeparatorChar)));
            Assert.That(Regex.IsMatch(content, @"User\s*Id\s*=\s*sa\s*;", RegexOptions.IgnoreCase), Is.False,
                relativePath + " connects as sa.");
            Assert.That(Regex.IsMatch(content, @";\s*Password=[^;$""']", RegexOptions.IgnoreCase), Is.False,
                relativePath + " contains a literal connection-string password.");
            Assert.That(Regex.IsMatch(content, @"^\s*\w*PASSWORD\s*=[ \t]*\S", RegexOptions.IgnoreCase | RegexOptions.Multiline), Is.False,
                relativePath + " assigns a literal password.");
            Assert.That(Regex.IsMatch(content, @"PASSWORD:-[^}]"), Is.False,
                relativePath + " has a default password.");
            Assert.That(Regex.IsMatch(content, @"else\s*\{\s*""[^""]+""\s*\}"), Is.False,
                relativePath + " falls back to a hard-coded password.");
        }

        private static string RepositoryRoot()
        {
            var directory = new DirectoryInfo(TestContext.CurrentContext.TestDirectory);
            while (directory != null && !File.Exists(Path.Combine(directory.FullName, "docker-compose.yml")))
                directory = directory.Parent;
            if (directory == null) Assert.Fail("Repository root not found.");
            return directory.FullName;
        }
    }
}
