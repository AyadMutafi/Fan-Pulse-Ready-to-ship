-- CreateTable
CREATE TABLE "TransferSweep" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sagaId" TEXT NOT NULL,
    "cutoff" DATETIME NOT NULL,
    "finishedAt" DATETIME NOT NULL,
    "outcome" TEXT NOT NULL,
    "manifest" TEXT NOT NULL,
    CONSTRAINT "TransferSweep_sagaId_fkey" FOREIGN KEY ("sagaId") REFERENCES "TransferSaga" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TransferReportCheck" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sagaId" TEXT NOT NULL,
    "originalId" TEXT NOT NULL,
    "checkedAt" DATETIME NOT NULL,
    "verified" BOOLEAN NOT NULL,
    "evidence" TEXT NOT NULL,
    CONSTRAINT "TransferReportCheck_sagaId_fkey" FOREIGN KEY ("sagaId") REFERENCES "TransferSaga" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TransferMetricSnapshot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sagaId" TEXT NOT NULL,
    "asOf" DATETIME NOT NULL,
    "version" TEXT NOT NULL,
    "payload" TEXT NOT NULL,
    "inputManifest" TEXT NOT NULL,
    CONSTRAINT "TransferMetricSnapshot_sagaId_fkey" FOREIGN KEY ("sagaId") REFERENCES "TransferSaga" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Match" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "homeTeamCode" TEXT NOT NULL,
    "homeTeamName" TEXT NOT NULL,
    "homeTeamFlag" TEXT NOT NULL,
    "awayTeamCode" TEXT NOT NULL,
    "awayTeamName" TEXT NOT NULL,
    "awayTeamFlag" TEXT NOT NULL,
    "homeScore" INTEGER NOT NULL DEFAULT 0,
    "awayScore" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'completed',
    "league" TEXT NOT NULL DEFAULT 'WC',
    "group" TEXT NOT NULL DEFAULT '',
    "minute" INTEGER,
    "matchDate" DATETIME,
    "homeSentiment" REAL,
    "awaySentiment" REAL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Match" ("awayScore", "awaySentiment", "awayTeamCode", "awayTeamFlag", "awayTeamName", "createdAt", "group", "homeScore", "homeSentiment", "homeTeamCode", "homeTeamFlag", "homeTeamName", "id", "league", "matchDate", "minute", "status", "updatedAt") SELECT "awayScore", "awaySentiment", "awayTeamCode", "awayTeamFlag", "awayTeamName", "createdAt", "group", "homeScore", "homeSentiment", "homeTeamCode", "homeTeamFlag", "homeTeamName", "id", "league", "matchDate", "minute", "status", "updatedAt" FROM "Match";
DROP TABLE "Match";
ALTER TABLE "new_Match" RENAME TO "Match";
CREATE INDEX "Match_status_matchDate_idx" ON "Match"("status", "matchDate");
CREATE INDEX "Match_league_status_matchDate_idx" ON "Match"("league", "status", "matchDate");
CREATE TABLE "new_LeaguePlayer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "webName" TEXT NOT NULL DEFAULT '',
    "teamCode" TEXT NOT NULL,
    "league" TEXT NOT NULL DEFAULT 'EPL',
    "season" TEXT NOT NULL DEFAULT '2026-27',
    "position" TEXT NOT NULL,
    "pulseScore" REAL,
    "previousPulseScore" REAL,
    "sentiment" REAL,
    "trend" TEXT,
    "photoUrl" TEXT,
    "fplId" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_LeaguePlayer" ("createdAt", "fplId", "id", "league", "name", "photoUrl", "position", "previousPulseScore", "pulseScore", "season", "sentiment", "teamCode", "trend", "updatedAt", "webName") SELECT "createdAt", "fplId", "id", "league", "name", "photoUrl", "position", "previousPulseScore", "pulseScore", "season", "sentiment", "teamCode", "trend", "updatedAt", "webName" FROM "LeaguePlayer";
DROP TABLE "LeaguePlayer";
ALTER TABLE "new_LeaguePlayer" RENAME TO "LeaguePlayer";
CREATE UNIQUE INDEX "LeaguePlayer_fplId_key" ON "LeaguePlayer"("fplId");
CREATE INDEX "LeaguePlayer_league_season_idx" ON "LeaguePlayer"("league", "season");
CREATE INDEX "LeaguePlayer_teamCode_idx" ON "LeaguePlayer"("teamCode");
CREATE INDEX "LeaguePlayer_position_idx" ON "LeaguePlayer"("position");
CREATE UNIQUE INDEX "LeaguePlayer_name_teamCode_season_key" ON "LeaguePlayer"("name", "teamCode", "season");
CREATE TABLE "new_TOTWPlayer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "totwId" TEXT NOT NULL,
    "playerName" TEXT NOT NULL,
    "teamCode" TEXT NOT NULL,
    "position" TEXT NOT NULL,
    "pulseScore" REAL NOT NULL DEFAULT 0,
    "sentiment" REAL,
    "matchInfo" TEXT NOT NULL DEFAULT '',
    "photoUrl" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TOTWPlayer_totwId_fkey" FOREIGN KEY ("totwId") REFERENCES "TeamOfTheWeek" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_TOTWPlayer" ("createdAt", "id", "matchInfo", "order", "photoUrl", "playerName", "position", "pulseScore", "sentiment", "teamCode", "totwId") SELECT "createdAt", "id", "matchInfo", "order", "photoUrl", "playerName", "position", "pulseScore", "sentiment", "teamCode", "totwId" FROM "TOTWPlayer";
DROP TABLE "TOTWPlayer";
ALTER TABLE "new_TOTWPlayer" RENAME TO "TOTWPlayer";
CREATE INDEX "TOTWPlayer_totwId_idx" ON "TOTWPlayer"("totwId");
CREATE TABLE "new_CuratedLink" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "matchId" TEXT,
    "matchLabel" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "sentimentScore" REAL,
    "sentimentLabel" TEXT NOT NULL DEFAULT 'neutral',
    "hashtags" TEXT NOT NULL DEFAULT '[]',
    "postedAt" DATETIME NOT NULL,
    "curatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "curatedBy" TEXT NOT NULL DEFAULT 'founder',
    "isActive" BOOLEAN NOT NULL DEFAULT true
);
INSERT INTO "new_CuratedLink" ("author", "content", "curatedAt", "curatedBy", "hashtags", "id", "isActive", "matchId", "matchLabel", "platform", "postedAt", "sentimentLabel", "sentimentScore", "url") SELECT "author", "content", "curatedAt", "curatedBy", "hashtags", "id", "isActive", "matchId", "matchLabel", "platform", "postedAt", "sentimentLabel", "sentimentScore", "url" FROM "CuratedLink";
DROP TABLE "CuratedLink";
ALTER TABLE "new_CuratedLink" RENAME TO "CuratedLink";
CREATE UNIQUE INDEX "CuratedLink_url_key" ON "CuratedLink"("url");
CREATE INDEX "CuratedLink_matchId_postedAt_idx" ON "CuratedLink"("matchId", "postedAt");
CREATE INDEX "CuratedLink_platform_postedAt_idx" ON "CuratedLink"("platform", "postedAt");
CREATE TABLE "new_BallonDorSource" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerName" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT 'web',
    "author" TEXT NOT NULL DEFAULT '',
    "content" TEXT NOT NULL DEFAULT '',
    "postedAt" DATETIME,
    "extractedData" TEXT NOT NULL DEFAULT '{}',
    "componentScore" REAL,
    "componentLabel" TEXT,
    "topQuote" TEXT,
    "analysisError" TEXT,
    "curatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "curatedBy" TEXT NOT NULL DEFAULT 'founder',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "BallonDorSource_playerName_fkey" FOREIGN KEY ("playerName") REFERENCES "BallonDorContender" ("name") ON DELETE NO ACTION ON UPDATE NO ACTION
);
INSERT INTO "new_BallonDorSource" ("analysisError", "author", "componentLabel", "componentScore", "content", "curatedAt", "curatedBy", "extractedData", "id", "isActive", "platform", "playerName", "postedAt", "sourceType", "topQuote", "url") SELECT "analysisError", "author", "componentLabel", "componentScore", "content", "curatedAt", "curatedBy", "extractedData", "id", "isActive", "platform", "playerName", "postedAt", "sourceType", "topQuote", "url" FROM "BallonDorSource";
DROP TABLE "BallonDorSource";
ALTER TABLE "new_BallonDorSource" RENAME TO "BallonDorSource";
CREATE UNIQUE INDEX "BallonDorSource_url_key" ON "BallonDorSource"("url");
CREATE INDEX "BallonDorSource_playerName_sourceType_postedAt_idx" ON "BallonDorSource"("playerName", "sourceType", "postedAt");
CREATE INDEX "BallonDorSource_sourceType_postedAt_idx" ON "BallonDorSource"("sourceType", "postedAt");
CREATE INDEX "BallonDorSource_platform_postedAt_idx" ON "BallonDorSource"("platform", "postedAt");
CREATE TABLE "new_BallonDorContender" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "nationCode" TEXT NOT NULL,
    "position" TEXT NOT NULL,
    "clubName" TEXT NOT NULL,
    "clubCode" TEXT NOT NULL,
    "ballonDorScore" REAL,
    "previousScore" REAL,
    "trend" TEXT,
    "reason" TEXT NOT NULL DEFAULT '',
    "awardWon" TEXT,
    "verifiedMatchFact" TEXT NOT NULL DEFAULT '',
    "photoUrl" TEXT,
    "statsScore" REAL,
    "articleScore" REAL,
    "socialScore" REAL,
    "statsSourceCount" INTEGER NOT NULL DEFAULT 0,
    "articleSourceCount" INTEGER NOT NULL DEFAULT 0,
    "socialSourceCount" INTEGER NOT NULL DEFAULT 0,
    "lastRecomputedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "adminNotes" TEXT,
    "manualBuzzScore" INTEGER,
    "lastBuzzRefreshAt" DATETIME
);
INSERT INTO "new_BallonDorContender" ("adminNotes", "articleScore", "articleSourceCount", "awardWon", "ballonDorScore", "clubCode", "clubName", "createdAt", "id", "isActive", "lastBuzzRefreshAt", "lastRecomputedAt", "manualBuzzScore", "name", "nationCode", "photoUrl", "position", "previousScore", "reason", "socialScore", "socialSourceCount", "statsScore", "statsSourceCount", "trend", "updatedAt", "verifiedMatchFact") SELECT "adminNotes", "articleScore", "articleSourceCount", "awardWon", "ballonDorScore", "clubCode", "clubName", "createdAt", "id", "isActive", "lastBuzzRefreshAt", "lastRecomputedAt", "manualBuzzScore", "name", "nationCode", "photoUrl", "position", "previousScore", "reason", "socialScore", "socialSourceCount", "statsScore", "statsSourceCount", "trend", "updatedAt", "verifiedMatchFact" FROM "BallonDorContender";
DROP TABLE "BallonDorContender";
ALTER TABLE "new_BallonDorContender" RENAME TO "BallonDorContender";
CREATE UNIQUE INDEX "BallonDorContender_name_key" ON "BallonDorContender"("name");
CREATE INDEX "BallonDorContender_ballonDorScore_idx" ON "BallonDorContender"("ballonDorScore");
CREATE INDEX "BallonDorContender_trend_idx" ON "BallonDorContender"("trend");
CREATE INDEX "BallonDorContender_nationCode_idx" ON "BallonDorContender"("nationCode");
CREATE TABLE "new_PulseBreakdown" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerId" TEXT NOT NULL,
    "matchPerformance" REAL,
    "fanSentiment" REAL,
    "aiNarrative" REAL,
    "momentumTrend" REAL,
    "matchPerformanceNote" TEXT NOT NULL DEFAULT '',
    "fanSentimentNote" TEXT NOT NULL DEFAULT '',
    "aiNarrativeNote" TEXT NOT NULL DEFAULT '',
    "momentumTrendNote" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PulseBreakdown_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "WCSelectionPlayer" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_PulseBreakdown" ("aiNarrative", "aiNarrativeNote", "createdAt", "fanSentiment", "fanSentimentNote", "id", "matchPerformance", "matchPerformanceNote", "momentumTrend", "momentumTrendNote", "playerId", "updatedAt") SELECT "aiNarrative", "aiNarrativeNote", "createdAt", "fanSentiment", "fanSentimentNote", "id", "matchPerformance", "matchPerformanceNote", "momentumTrend", "momentumTrendNote", "playerId", "updatedAt" FROM "PulseBreakdown";
DROP TABLE "PulseBreakdown";
ALTER TABLE "new_PulseBreakdown" RENAME TO "PulseBreakdown";
CREATE UNIQUE INDEX "PulseBreakdown_playerId_key" ON "PulseBreakdown"("playerId");
CREATE TABLE "new_SocialPost" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "platform" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "author" TEXT NOT NULL DEFAULT '',
    "content" TEXT NOT NULL DEFAULT '',
    "language" TEXT NOT NULL DEFAULT 'en',
    "sentiment" REAL,
    "likes" INTEGER NOT NULL DEFAULT 0,
    "replies" INTEGER NOT NULL DEFAULT 0,
    "shares" INTEGER NOT NULL DEFAULT 0,
    "teamTag" TEXT NOT NULL DEFAULT '',
    "searchQuery" TEXT NOT NULL DEFAULT '',
    "postedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_SocialPost" ("author", "content", "createdAt", "id", "language", "likes", "platform", "postId", "postedAt", "replies", "searchQuery", "sentiment", "shares", "teamTag", "updatedAt") SELECT "author", "content", "createdAt", "id", "language", "likes", "platform", "postId", "postedAt", "replies", "searchQuery", "sentiment", "shares", "teamTag", "updatedAt" FROM "SocialPost";
DROP TABLE "SocialPost";
ALTER TABLE "new_SocialPost" RENAME TO "SocialPost";
CREATE UNIQUE INDEX "SocialPost_platform_postId_key" ON "SocialPost"("platform", "postId");
CREATE TABLE "new_SentimentSummary" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "teamCode" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "avgSentiment" REAL,
    "postCount" INTEGER NOT NULL DEFAULT 0,
    "positiveRatio" REAL,
    "topTopics" TEXT NOT NULL DEFAULT '[]',
    "platform" TEXT NOT NULL DEFAULT 'all',
    "period" TEXT NOT NULL DEFAULT '24h',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_SentimentSummary" ("avgSentiment", "createdAt", "id", "language", "period", "platform", "positiveRatio", "postCount", "teamCode", "topTopics", "updatedAt") SELECT "avgSentiment", "createdAt", "id", "language", "period", "platform", "positiveRatio", "postCount", "teamCode", "topTopics", "updatedAt" FROM "SentimentSummary";
DROP TABLE "SentimentSummary";
ALTER TABLE "new_SentimentSummary" RENAME TO "SentimentSummary";
CREATE UNIQUE INDEX "SentimentSummary_teamCode_language_platform_period_key" ON "SentimentSummary"("teamCode", "language", "platform", "period");
CREATE TABLE "new_FeedPost" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "monitorId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "author" TEXT NOT NULL DEFAULT '',
    "content" TEXT NOT NULL DEFAULT '',
    "language" TEXT NOT NULL DEFAULT 'en',
    "sentimentScore" REAL,
    "positiveRatio" REAL,
    "mentionedPlayers" TEXT NOT NULL DEFAULT '[]',
    "topQuote" TEXT,
    "postedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "analyzedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FeedPost_monitorId_fkey" FOREIGN KEY ("monitorId") REFERENCES "FeedMonitor" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_FeedPost" ("analyzedAt", "author", "content", "id", "language", "mentionedPlayers", "monitorId", "platform", "positiveRatio", "postedAt", "sentimentScore", "topQuote", "url") SELECT "analyzedAt", "author", "content", "id", "language", "mentionedPlayers", "monitorId", "platform", "positiveRatio", "postedAt", "sentimentScore", "topQuote", "url" FROM "FeedPost";
DROP TABLE "FeedPost";
ALTER TABLE "new_FeedPost" RENAME TO "FeedPost";
CREATE UNIQUE INDEX "FeedPost_url_key" ON "FeedPost"("url");
CREATE INDEX "FeedPost_monitorId_analyzedAt_idx" ON "FeedPost"("monitorId", "analyzedAt");
CREATE INDEX "FeedPost_mentionedPlayers_idx" ON "FeedPost"("mentionedPlayers");
CREATE TABLE "new_PlayerSentiment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerId" TEXT NOT NULL,
    "monitorId" TEXT,
    "sentiment" REAL,
    "postCount" INTEGER NOT NULL DEFAULT 0,
    "positiveRatio" REAL,
    "topQuotes" TEXT NOT NULL DEFAULT '[]',
    "avgEngagement" REAL NOT NULL DEFAULT 0,
    "analyzedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_PlayerSentiment" ("analyzedAt", "avgEngagement", "id", "monitorId", "playerId", "positiveRatio", "postCount", "sentiment", "topQuotes", "updatedAt") SELECT "analyzedAt", "avgEngagement", "id", "monitorId", "playerId", "positiveRatio", "postCount", "sentiment", "topQuotes", "updatedAt" FROM "PlayerSentiment";
DROP TABLE "PlayerSentiment";
ALTER TABLE "new_PlayerSentiment" RENAME TO "PlayerSentiment";
CREATE UNIQUE INDEX "PlayerSentiment_playerId_key" ON "PlayerSentiment"("playerId");
CREATE INDEX "PlayerSentiment_monitorId_idx" ON "PlayerSentiment"("monitorId");
CREATE TABLE "new_TransferSaga" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerName" TEXT NOT NULL,
    "playerNationCode" TEXT NOT NULL DEFAULT '',
    "fromClubCode" TEXT NOT NULL DEFAULT '',
    "fromClubName" TEXT NOT NULL DEFAULT '',
    "toClubCode" TEXT NOT NULL,
    "toClubName" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "feeReported" TEXT NOT NULL DEFAULT '',
    "tier1Count" INTEGER NOT NULL DEFAULT 0,
    "fanReadLikelihood" REAL,
    "buzzVolume" INTEGER,
    "buzzTrend" TEXT,
    "excitedPct" REAL,
    "skepticalPct" REAL,
    "dreadingPct" REAL,
    "avgSentiment" REAL,
    "firstReportedAt" DATETIME,
    "lastUpdatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" DATETIME,
    "resolutionUrl" TEXT,
    "resolutionNotes" TEXT,
    "playerPhotoUrl" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "sweepAttemptAt" DATETIME,
    "sweepCompleteAt" DATETIME
);
INSERT INTO "new_TransferSaga" ("avgSentiment", "buzzTrend", "buzzVolume", "createdAt", "dreadingPct", "excitedPct", "fanReadLikelihood", "feeReported", "firstReportedAt", "fromClubCode", "fromClubName", "id", "lastUpdatedAt", "playerName", "playerNationCode", "playerPhotoUrl", "resolutionNotes", "resolutionUrl", "resolvedAt", "skepticalPct", "status", "tier1Count", "toClubCode", "toClubName", "updatedAt") SELECT "avgSentiment", "buzzTrend", "buzzVolume", "createdAt", "dreadingPct", "excitedPct", "fanReadLikelihood", "feeReported", "firstReportedAt", "fromClubCode", "fromClubName", "id", "lastUpdatedAt", "playerName", "playerNationCode", "playerPhotoUrl", "resolutionNotes", "resolutionUrl", "resolvedAt", "skepticalPct", "status", "tier1Count", "toClubCode", "toClubName", "updatedAt" FROM "TransferSaga";
DROP TABLE "TransferSaga";
ALTER TABLE "new_TransferSaga" RENAME TO "TransferSaga";
CREATE INDEX "TransferSaga_status_buzzVolume_idx" ON "TransferSaga"("status", "buzzVolume");
CREATE INDEX "TransferSaga_status_lastUpdatedAt_idx" ON "TransferSaga"("status", "lastUpdatedAt");
CREATE UNIQUE INDEX "TransferSaga_playerName_toClubCode_key" ON "TransferSaga"("playerName", "toClubCode");
CREATE TABLE "new_TransferPost" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sagaId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "author" TEXT NOT NULL DEFAULT '',
    "content" TEXT NOT NULL DEFAULT '',
    "url" TEXT NOT NULL,
    "sentimentScore" REAL,
    "sentimentLabel" TEXT,
    "postedAt" DATETIME,
    "analyzedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TransferPost_sagaId_fkey" FOREIGN KEY ("sagaId") REFERENCES "TransferSaga" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_TransferPost" ("analyzedAt", "author", "content", "createdAt", "id", "platform", "postedAt", "sagaId", "sentimentLabel", "sentimentScore", "url") SELECT "analyzedAt", "author", "content", "createdAt", "id", "platform", "postedAt", "sagaId", "sentimentLabel", "sentimentScore", "url" FROM "TransferPost";
DROP TABLE "TransferPost";
ALTER TABLE "new_TransferPost" RENAME TO "TransferPost";
CREATE UNIQUE INDEX "TransferPost_url_key" ON "TransferPost"("url");
CREATE INDEX "TransferPost_sagaId_postedAt_idx" ON "TransferPost"("sagaId", "postedAt");
CREATE INDEX "TransferPost_sagaId_sentimentLabel_idx" ON "TransferPost"("sagaId", "sentimentLabel");
CREATE TABLE "new_SentimentTimeline" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sagaId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "excitedPct" REAL,
    "skepticalPct" REAL,
    "dreadingPct" REAL,
    "avgSentiment" REAL,
    "postCount" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SentimentTimeline_sagaId_fkey" FOREIGN KEY ("sagaId") REFERENCES "TransferSaga" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_SentimentTimeline" ("avgSentiment", "createdAt", "date", "dreadingPct", "excitedPct", "id", "postCount", "sagaId", "skepticalPct", "updatedAt") SELECT "avgSentiment", "createdAt", "date", "dreadingPct", "excitedPct", "id", "postCount", "sagaId", "skepticalPct", "updatedAt" FROM "SentimentTimeline";
DROP TABLE "SentimentTimeline";
ALTER TABLE "new_SentimentTimeline" RENAME TO "SentimentTimeline";
CREATE INDEX "SentimentTimeline_sagaId_date_idx" ON "SentimentTimeline"("sagaId", "date");
CREATE UNIQUE INDEX "SentimentTimeline_sagaId_date_key" ON "SentimentTimeline"("sagaId", "date");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "TransferSweep_sagaId_cutoff_idx" ON "TransferSweep"("sagaId", "cutoff");

-- CreateIndex
CREATE INDEX "TransferReportCheck_sagaId_originalId_checkedAt_idx" ON "TransferReportCheck"("sagaId", "originalId", "checkedAt");

-- CreateIndex
CREATE INDEX "TransferMetricSnapshot_sagaId_asOf_idx" ON "TransferMetricSnapshot"("sagaId", "asOf");

