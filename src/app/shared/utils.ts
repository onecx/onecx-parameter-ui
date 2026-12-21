import { SelectItem } from 'primeng/api'

// This object encapsulates functions because ...
//  ...Jasmine has problems to spying direct imported functions
export const Utils = {
  mapping_error_status(status: number): number {
    return [400, 401, 403, 404, 500].includes(status) ? status : 0
  },

  limitText(text: string | undefined, limit: number): string {
    if (text) {
      return text.length < limit ? text : text.substring(0, limit) + '...'
    } else {
      return ''
    }
  },

  copyToClipboard(text?: string): void {
    if (text) navigator.clipboard.writeText(text).catch((err) => console.error(err))
  },

  /**
   *  DROPDOWN
   */
  dropDownSortItemsByLabel(a: SelectItem, b: SelectItem): number {
    return (a.label ? a.label.toUpperCase() : '').localeCompare(b.label ? b.label.toUpperCase() : '')
  },
  dropDownGetLabelByValue(ddArray: SelectItem[], val: string): string | undefined {
    const a: any = ddArray.find((item: SelectItem) => {
      return item?.value == val
    })
    return a.label
  },

  /**
   *  SORTING
   */
  sortByLocale(a: any, b: any): number {
    return a.toUpperCase().localeCompare(b.toUpperCase())
  },
  sortByDisplayName(a: any, b: any): number {
    return (a.displayName ? a.displayName.toUpperCase() : '').localeCompare(
      b.displayName ? b.displayName.toUpperCase() : ''
    )
  },

  /****************************************************************************
   *  HELPER to manage fields wit various content type
   *    Important do not calculate such things in HTML!
   */
  /**
   * Format the duration between two ISO timestamps as "d day(s) HH:MM:SS".
   * Returns '' for missing or unparsable values. Days >= 24h are kept as days
   * (a plain HH:MM:SS clock would silently wrap around).
   */
  calcDuration(start: string, end: string): string {
    if (!start || !end) return ''
    const startMs = Date.parse(start)
    const endMs = Date.parse(end)
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) return ''
    const diffMs = Math.abs(endMs - startMs)
    const totalSeconds = Math.floor(diffMs / 1000)
    const days = Math.floor(totalSeconds / 86400)
    const hours = Math.floor((totalSeconds % 86400) / 3600)
    const minutes = Math.floor((totalSeconds % 3600) / 60)
    const seconds = totalSeconds % 60
    const pad = (v: number): string => String(v).padStart(2, '0')
    const clock = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
    if (days === 0) return clock
    const dayLabel = days === 1 ? 'day' : 'days'
    return `${days} ${dayLabel} ${clock}`
  },

  /**
   * Check whether a value is a finite number - accepts numbers and
   * numeric strings ('123', '1e5', '-4.5'), rejects everything else
   * ('abc', '', ' ', {}, Infinity, NaN, null, undefined, boolean).
   */
  isFiniteNumber(val: unknown): boolean {
    if (typeof val === 'number') return Number.isFinite(val)
    if (typeof val !== 'string' || val.trim() === '') return false
    return Number.isFinite(Number(val))
  },
  displayValueType(val: any): string {
    if (val === undefined || val === null) return 'UNKNOWN'
    return (typeof val).toUpperCase()
  },
  displayValue(val: any): string {
    if (typeof val === 'boolean') return '' + val // true | false
    if (!val) return ''
    return typeof val === 'object' ? '{ ... }' : '' + val
  },
  displayValue2(val: any, impVal: any): string {
    if (typeof val === 'boolean') return '' + val // true | false
    const v = val ?? impVal
    if (typeof v === 'boolean') return '' + v
    if (!v) return ''
    return typeof v === 'object' ? '{ ... }' : '' + v
  },

  // value can be boolean
  displayEqualityState(val1: any, val2: any): string {
    if (typeof val1 !== typeof val2) return 'FALSE'
    if (typeof val1 === 'boolean') return (val1 === val2).toString().toLocaleUpperCase()
    if (!val1 && !val2) return 'UNDEFINED' // typeof null == object!
    if (typeof val1 === 'object') return (JSON.stringify(val1) === JSON.stringify(val2)).toString().toLocaleUpperCase()
    return (val1 === val2).toString().toLocaleUpperCase()
  }
}
