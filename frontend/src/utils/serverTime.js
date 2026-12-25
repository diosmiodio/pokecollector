import { parseISO } from 'date-fns'

// The API sends UTC times without a zone, which JavaScript would read as local
// time. Plain dates have no time to convert and stay on their calendar day.
export function parseServerTime(value) {
  const isTimeWithoutZone = /T[\d:.]+$/.test(value)
  return parseISO(isTimeWithoutZone ? `${value}Z` : value)
}
