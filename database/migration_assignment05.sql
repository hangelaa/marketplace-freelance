/*
    Assignment 05 - project workspace, messaging, delivery/revision and reviews.
    Run once in SSMS AFTER schema.sql (and seed.sql). The script is idempotent: running it again is safe.
    It only ADDS things: four new tables and two extra project statuses. Existing rows stay valid.
*/

USE FreelanceMarketplaceDB;
GO

/* Filtered indexes need these options (SSMS turns them on by default, sqlcmd does not) */
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

/* 1. Project lifecycle: add the statuses Submitted and Requested Revision */
IF EXISTS (SELECT 1 FROM sys.check_constraints
           WHERE name = 'CK_Projects_Status' AND parent_object_id = OBJECT_ID('dbo.Projects'))
    ALTER TABLE dbo.Projects DROP CONSTRAINT CK_Projects_Status;
GO

ALTER TABLE dbo.Projects ADD CONSTRAINT CK_Projects_Status
    CHECK (ProjectStatus IN ('Draft', 'Open', 'In Progress', 'Submitted', 'Requested Revision', 'Completed', 'Cancelled'));
GO

/* 2. Messages between the client and the selected freelancer (one conversation per project) */
IF OBJECT_ID('dbo.ProjectMessages', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ProjectMessages (
        MessageID   INT IDENTITY(1,1) NOT NULL,
        ProjectID   INT NOT NULL,
        SenderID    INT NOT NULL,
        Body        NVARCHAR(2000) NOT NULL,
        SentAt      DATETIME2(0) NOT NULL
            CONSTRAINT DF_ProjectMessages_SentAt DEFAULT (SYSDATETIME()),
        ReadAt      DATETIME2(0) NULL,   -- NULL = not read yet by the other party

        CONSTRAINT PK_ProjectMessages PRIMARY KEY (MessageID),
        CONSTRAINT FK_ProjectMessages_Projects FOREIGN KEY (ProjectID) REFERENCES dbo.Projects(ProjectID),
        CONSTRAINT FK_ProjectMessages_Sender FOREIGN KEY (SenderID) REFERENCES dbo.Users(UserID),
        CONSTRAINT CK_ProjectMessages_Body CHECK (LEN(LTRIM(RTRIM(Body))) > 0)
    );
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ProjectMessages_Project' AND object_id = OBJECT_ID('dbo.ProjectMessages'))
    CREATE INDEX IX_ProjectMessages_Project ON dbo.ProjectMessages(ProjectID, MessageID);
GO

/* 3. Work deliveries and revision requests; every version is kept as history */
IF OBJECT_ID('dbo.ProjectSubmissions', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ProjectSubmissions (
        SubmissionID        INT IDENTITY(1,1) NOT NULL,
        ProjectID           INT NOT NULL,
        VersionNumber       INT NOT NULL,
        Description         NVARCHAR(4000) NOT NULL,
        ResultURL           NVARCHAR(2048) NOT NULL,
        SubmissionStatus    NVARCHAR(20) NOT NULL
            CONSTRAINT DF_ProjectSubmissions_Status DEFAULT ('Pending Review'),
        SubmittedAt         DATETIME2(0) NOT NULL
            CONSTRAINT DF_ProjectSubmissions_SubmittedAt DEFAULT (SYSDATETIME()),
        ReviewedAt          DATETIME2(0) NULL,
        ReviewNote          NVARCHAR(2000) NULL,   -- the client's explanation when a revision is requested

        CONSTRAINT PK_ProjectSubmissions PRIMARY KEY (SubmissionID),
        CONSTRAINT FK_ProjectSubmissions_Projects FOREIGN KEY (ProjectID) REFERENCES dbo.Projects(ProjectID),
        CONSTRAINT UQ_ProjectSubmissions_Version UNIQUE (ProjectID, VersionNumber),
        CONSTRAINT CK_ProjectSubmissions_Status
            CHECK (SubmissionStatus IN ('Pending Review', 'Approved', 'Revision Requested'))
    );
END;
GO

/* At most one delivery per project can be waiting for the client's decision */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_ProjectSubmissions_OnePending' AND object_id = OBJECT_ID('dbo.ProjectSubmissions'))
    CREATE UNIQUE INDEX UX_ProjectSubmissions_OnePending
        ON dbo.ProjectSubmissions(ProjectID) WHERE SubmissionStatus = 'Pending Review';
GO

/* 4. Ratings and feedback; each party can review the other once per project */
IF OBJECT_ID('dbo.Reviews', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Reviews (
        ReviewID    INT IDENTITY(1,1) NOT NULL,
        ProjectID   INT NOT NULL,
        ReviewerID  INT NOT NULL,
        RevieweeID  INT NOT NULL,
        Rating      TINYINT NOT NULL,
        Feedback    NVARCHAR(2000) NULL,
        CreatedAt   DATETIME2(0) NOT NULL
            CONSTRAINT DF_Reviews_CreatedAt DEFAULT (SYSDATETIME()),

        CONSTRAINT PK_Reviews PRIMARY KEY (ReviewID),
        CONSTRAINT FK_Reviews_Projects FOREIGN KEY (ProjectID) REFERENCES dbo.Projects(ProjectID),
        CONSTRAINT FK_Reviews_Reviewer FOREIGN KEY (ReviewerID) REFERENCES dbo.Users(UserID),
        CONSTRAINT FK_Reviews_Reviewee FOREIGN KEY (RevieweeID) REFERENCES dbo.Users(UserID),
        CONSTRAINT UQ_Reviews_Project_Reviewer UNIQUE (ProjectID, ReviewerID),
        CONSTRAINT CK_Reviews_Rating CHECK (Rating BETWEEN 1 AND 5),
        CONSTRAINT CK_Reviews_NotSelf CHECK (ReviewerID <> RevieweeID)
    );
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Reviews_Reviewee' AND object_id = OBJECT_ID('dbo.Reviews'))
    CREATE INDEX IX_Reviews_Reviewee ON dbo.Reviews(RevieweeID);
GO

/* 5. In-app notifications (optional feature 7.1): new proposal, accept/reject, message, delivery,
      revision request, completion and new review. ReadAt is NULL while unread. */
IF OBJECT_ID('dbo.Notifications', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Notifications (
        NotificationID  INT IDENTITY(1,1) NOT NULL,
        UserID          INT NOT NULL,
        Kind            NVARCHAR(40) NOT NULL,
        Title           NVARCHAR(200) NOT NULL,
        ProjectID       INT NULL,
        ProjectTitle    NVARCHAR(200) NULL,
        CreatedAt       DATETIME2(0) NOT NULL
            CONSTRAINT DF_Notifications_CreatedAt DEFAULT (SYSDATETIME()),
        ReadAt          DATETIME2(0) NULL,

        CONSTRAINT PK_Notifications PRIMARY KEY (NotificationID),
        CONSTRAINT FK_Notifications_Users FOREIGN KEY (UserID) REFERENCES dbo.Users(UserID),
        CONSTRAINT FK_Notifications_Projects FOREIGN KEY (ProjectID) REFERENCES dbo.Projects(ProjectID),
        CONSTRAINT CK_Notifications_Kind CHECK (Kind IN (
            'proposal_received', 'proposal_accepted', 'proposal_rejected', 'message_received',
            'work_submitted', 'revision_requested', 'project_completed', 'review_received'))
    );
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Notifications_User' AND object_id = OBJECT_ID('dbo.Notifications'))
    CREATE INDEX IX_Notifications_User ON dbo.Notifications(UserID, NotificationID);
GO

/* Quick check: should list the four new tables */
SELECT name FROM sys.tables WHERE name IN ('ProjectMessages', 'ProjectSubmissions', 'Reviews', 'Notifications') ORDER BY name;
GO
