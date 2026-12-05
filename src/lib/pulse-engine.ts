import type { PrismaClient } from '@prisma/client'
export interface PulseComponents {
  matchPerformance: number
  fanSentiment: number
  aiNarrative: number
  momentumTrend: number
  overall: number
  matchPerformanceNote: string
  fanSentimentNote: string
  aiNarrativeNote: string
  momentumTrendNote: string
}
export interface ComputeResult {
  playersComputed: number
  breakdownsWritten: number
  errors: string[]
}
export async function computeAllPulseScores(
  _db: PrismaClient,
  _stageId?: string,
): Promise<ComputeResult> {
  return {
    playersComputed: 0,
    breakdownsWritten: 0,
    errors: ['Awaiting A1 evidence manifests'],
  }
}
export async function computePlayerPulseScore(
  _db: PrismaClient,
  _playerId: string,
): Promise<PulseComponents | null> {
  return null
}
