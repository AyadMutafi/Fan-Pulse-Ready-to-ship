-- Dedicated empty Turso database only. Never drops or resets existing votes.
CREATE TABLE FanVote (
  id TEXT PRIMARY KEY NOT NULL, teamCode TEXT NOT NULL, score INTEGER NOT NULL,
  sessionId TEXT NOT NULL, matchId TEXT, intensity INTEGER, context TEXT NOT NULL DEFAULT 'GENERAL',
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL,
  UNIQUE(teamCode, sessionId), UNIQUE(matchId, sessionId)
);
CREATE INDEX FanVote_team_time ON FanVote(teamCode, createdAt);
CREATE INDEX FanVote_match_time ON FanVote(matchId, createdAt);
CREATE TABLE PlayerBallot (
  season TEXT NOT NULL, fixture INTEGER NOT NULL, player INTEGER NOT NULL, voter TEXT NOT NULL,
  week INTEGER NOT NULL, club TEXT NOT NULL, name TEXT NOT NULL, mood TEXT NOT NULL,
  kickoff DATETIME NOT NULL, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL, PRIMARY KEY(season, fixture, player, voter)
);
-- Natural saga key. The local saga row may be rebuilt and must never cascade-delete votes.
CREATE TABLE TransferVote (
  id TEXT PRIMARY KEY NOT NULL, sagaId TEXT NOT NULL, vote TEXT NOT NULL, sessionId TEXT NOT NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL,
  UNIQUE(sagaId, sessionId)
);
CREATE INDEX TransferVote_counts ON TransferVote(sagaId, vote);
CREATE INDEX TransferVote_session ON TransferVote(sessionId);
