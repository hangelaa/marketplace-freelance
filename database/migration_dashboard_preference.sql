IF COL_LENGTH(N'dbo.Users', N'DashboardPreference') IS NULL
BEGIN
    ALTER TABLE dbo.Users ADD DashboardPreference NVARCHAR(10) NULL CONSTRAINT CK_Users_DashboardPreference CHECK (DashboardPreference IN ('employer', 'freelancer'));
END;
GO
