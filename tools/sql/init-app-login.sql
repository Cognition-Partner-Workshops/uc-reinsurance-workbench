-- Creates the database and the least-privilege login the API connects with.
-- Run as an administrator; REINSURANCE_DB_PASSWORD is read from the environment by sqlcmd.
-- Idempotent: re-running it rotates the application login's password.
IF DB_ID(N'ReinsuranceWorkbench') IS NULL CREATE DATABASE [ReinsuranceWorkbench];
GO
IF SUSER_ID(N'reinsurance_app') IS NULL
    CREATE LOGIN [reinsurance_app] WITH PASSWORD = N'$(REINSURANCE_DB_PASSWORD)', DEFAULT_DATABASE = [ReinsuranceWorkbench], CHECK_POLICY = ON;
ELSE
    ALTER LOGIN [reinsurance_app] WITH PASSWORD = N'$(REINSURANCE_DB_PASSWORD)';
GO
USE [ReinsuranceWorkbench];
GO
IF DATABASE_PRINCIPAL_ID(N'reinsurance_app') IS NULL
    CREATE USER [reinsurance_app] FOR LOGIN [reinsurance_app];
-- Data access plus DDL, which the EF6 migrations at API start and DBCC CHECKIDENT in the reseed need.
-- No server roles and no access to other databases.
ALTER ROLE [db_datareader] ADD MEMBER [reinsurance_app];
ALTER ROLE [db_datawriter] ADD MEMBER [reinsurance_app];
ALTER ROLE [db_ddladmin] ADD MEMBER [reinsurance_app];
GO
