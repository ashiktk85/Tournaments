export type Mode = 'league' | 'knockout' | 'groups' | 'leagueko'

export interface Tournament {
  id?: number
  name: string
  mode: Mode
  legs: 1 | 2
  pointsWin: number
  pointsDraw: number
  pointsLoss: number
  cloudId?: string
  groupCount?: number
  playoffTeams?: number
  koLegs?: 1 | 2
  thirdPlace?: boolean
  qualifiers?: number
  status: 'setup' | 'active' | 'done'
  createdAt: number
}

export interface Team {
  id?: number
  tournamentId: number
  name: string
  shortName: string
  group?: string
  logo?: string
}

export interface Player {
  id?: number
  teamId: number
  name: string
  number?: number
  photo?: string
}

export interface Match {
  id?: number
  tournamentId: number
  stage: string
  round: number
  leg: number
  group?: string
  homeId: number | null
  awayId: number | null
  homeScore?: number
  awayScore?: number
  homePens?: number
  awayPens?: number
  tie?: number
  bye?: boolean
  third?: boolean
  nextMatchId?: number
}

export interface Goal {
  id?: number
  matchId: number
  teamId: number
  playerId: number
  minute?: number
}
