/**
 * Peak-hour price warning for the Web composer.
 *
 * DeepSeek bills peak and off-peak rates: peak is twice the off-peak price,
 * and peak hours are 01:00-04:00 and 06:00-10:00 UTC, Monday through Friday,
 * excluding Chinese public holidays. This module draws two surfaces:
 *
 * - an ambient pill below the composer card with the current rate period and
 *   the local clock of the next change;
 * - during peak, a pause notice above the composer card explaining that the
 *   Host holds prompts until peak ends, with a "run now" control that releases
 *   the current window through the Host `/peak now` command.
 *
 * The rate windows are computed from the browser clock in UTC. The pause
 * itself belongs to the Host half; this module only reports and releases it.
 */

window.__ModuleLoader__.load({
  id: '@local/peak-hours',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** Dictionary namespace registered into the Client locale service. */
    const NS = 'peakHours'
    const MINUTE = 60_000
    const HOUR = 3_600_000
    const DAY = 24 * HOUR

    /** Peak windows in UTC hours, `[start, end)`: 01:00-04:00 and 06:00-10:00. */
    const PEAK_WINDOWS = [[1, 4], [6, 10]]

    /**
     * Chinese public holidays that the pricing page exempts, as UTC dates.
     * A holiday covers its whole Beijing day; the two peak windows (01-04 and
     * 06-10 UTC) fall between 09:00 and 18:00 Beijing, so UTC dates match the
     * official calendar. 2026 schedule: State Council notice of 2025-11-04.
     * The Host half carries the same table in `peak-window.js`.
     */
    const HOLIDAYS_UTC_2026 = [
      '2026-01-01', '2026-01-02', '2026-01-03',
      '2026-02-15', '2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19',
      '2026-02-20', '2026-02-21', '2026-02-22', '2026-02-23',
      '2026-04-04', '2026-04-05', '2026-04-06',
      '2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05',
      '2026-06-19', '2026-06-20', '2026-06-21',
      '2026-09-25', '2026-09-26', '2026-09-27',
      '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04', '2026-10-05',
      '2026-10-06', '2026-10-07',
    ]
    const HOLIDAYS = new Set(HOLIDAYS_UTC_2026)

    /** How far ahead the next peak is searched; covers a nine-day holiday plus a weekend. */
    const LOOKAHEAD_DAYS = 14

    /** Display language of the visitor, used for the local-clock readings. */
    const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

    /**
     * End of a peak window this page already released. The Host holds the
     * authority; this mirror keeps every open tab showing the same state
     * across reloads, and a storage event re-syncs the others.
     */
    const RELEASED_KEY = 'peak-hours:releasedUntil'

    /** @returns {number} the released window end remembered by this browser, or 0. */
    function readReleased() {
      try {
        return Number(localStorage.getItem(RELEASED_KEY)) || 0
      } catch {
        return 0
      }
    }

    /** @param {number} until - released window end, epoch milliseconds. */
    function rememberReleased(until) {
      releasedUntil = until
      try {
        localStorage.setItem(RELEASED_KEY, String(until))
      } catch {
        // A blocked storage area only costs the reload memory, never the release.
      }
      refresh(true)
    }

    let releasedUntil = readReleased()

    /** English dictionary, the fallback when the locale service is unavailable. */
    const en = {
      'status.peak': 'Peak',
      'status.off': 'Off-peak',
      'peak.until': 'until {clock} ({in})',
      'off.nextAt': 'peak {when} (in {in})',
      'duration.now': 'moments',
      'duration.m': '{m} min',
      'duration.h': '{h}h',
      'duration.hm': '{h}h {m}m',
      'duration.d': '{d}d',
      'duration.dh': '{d}d {h}h',
      'tip.peakHead': 'Peak rates: 2× the off-peak price.',
      'tip.offHead': 'Off-peak rates: half the peak price.',
      'tip.currentWindow': 'This window: {start}–{end} ({zone}).',
      'tip.endsAt': 'Ends at {time} ({in}).',
      'tip.nextWindow': 'Next peak: {when}–{end} ({in}).',
      'tip.utc': 'Peak is 01:00–04:00 and 06:00–10:00 UTC, Monday to Friday, excluding Chinese public holidays.',
      'tip.staleHolidays': 'Chinese holiday dates are known only through 2026; later holidays count as peak.',
      'pause.title': 'Peak-hour pause',
      'pause.body': 'Model calls wait for peak rates to end; the work resumes on its own.',
      'pause.release': 'Release now',
      'pause.releaseHint': 'Releases the pause until this window ends; messages are billed at 2×.',
      'pause.releasing': 'Releasing…',
      'pause.released': 'Pause released until {clock}: messages run at peak rates.',
      'pause.rehold': 'Pause again',
      'pause.reholdHint': 'Holds new turns again until this peak window ends.',
      'pause.failed': 'Could not release the pause. Try again.',
      'pause.holdFailed': 'Could not pause again. Try again.',
    }

    /** Brazilian Portuguese dictionary, checked against the English key set. */
    const pt = {
      'status.peak': 'Sobretaxa',
      'status.off': 'Sem sobretaxa',
      'peak.until': 'até {clock} ({in})',
      'off.nextAt': 'pico {when} (em {in})',
      'duration.now': 'instantes',
      'duration.m': '{m} min',
      'duration.h': '{h}h',
      'duration.hm': '{h}h {m}min',
      'duration.d': '{d}d',
      'duration.dh': '{d}d {h}h',
      'tip.peakHead': 'Tarifa de pico: 2× o preço fora de pico.',
      'tip.offHead': 'Tarifa fora de pico: metade do preço de pico.',
      'tip.currentWindow': 'Janela atual: {start}–{end} ({zone}).',
      'tip.endsAt': 'Termina às {time} ({in}).',
      'tip.nextWindow': 'Próximo pico: {when}–{end} ({in}).',
      'tip.utc': 'O pico é 01:00–04:00 e 06:00–10:00 UTC, de segunda a sexta, exceto feriados chineses.',
      'tip.staleHolidays': 'Só conheço feriados chineses até 2026; depois disso eles contam como pico.',
      'pause.title': 'Pausa de sobretaxa',
      'pause.body': 'As chamadas ao modelo esperam a sobretaxa acabar e voltam sozinhas.',
      'pause.release': 'Liberar agora',
      'pause.releaseHint': 'Libera a pausa até o fim desta janela; as mensagens são cobradas com 2×.',
      'pause.releasing': 'Liberando…',
      'pause.released': 'Pausa liberada até {clock}: as mensagens rodam com sobretaxa.',
      'pause.rehold': 'Pausar de novo',
      'pause.reholdHint': 'Volta a segurar novos turnos até o fim desta janela de pico.',
      'pause.failed': 'Não foi possível liberar agora. Tente novamente.',
      'pause.holdFailed': 'Não foi possível pausar de novo. Tente novamente.',
    }

    /**
     * Fill `{name}` placeholders for the fallback dictionary; the locale
     * service performs the same substitution for the registered namespace.
     * @param {string} template - dictionary value.
     * @param {Record<string, unknown>} [params] - placeholder values.
     * @returns {string} the rendered copy.
     */
    function fill(template, params) {
      if (params === undefined) return template
      return template.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match))
    }

    /**
     * Translate through a seat when the renderer supplied one.
     * @param {((key: string, params?: Record<string, unknown>) => string) | undefined} seat - slot `t` seat.
     * @returns {(key: string, params?: Record<string, unknown>) => string} translate function.
     */
    function translateWith(seat) {
      if (typeof seat === 'function') return seat
      return (key, params) => fill(en[key] ?? key, params)
    }

    let formatters = null

    /**
     * Clock formatters that follow the interface language. The locale service
     * mirrors the active language into `<html lang>`, so a language switch
     * rebuilds them on the next render.
     * @returns {{ time: Intl.DateTimeFormat, dayTime: Intl.DateTimeFormat, date: Intl.DateTimeFormat }} formatters.
     */
    function clockFormatters() {
      const language = typeof document === 'undefined'
        ? undefined
        : document.documentElement.lang || undefined
      if (formatters !== null && formatters.language === language) return formatters
      formatters = {
        language,
        time: new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit' }),
        dayTime: new Intl.DateTimeFormat(language, { weekday: 'short', hour: '2-digit', minute: '2-digit' }),
        date: new Intl.DateTimeFormat(language, { year: 'numeric', month: '2-digit', day: '2-digit' }),
      }
      return formatters
    }

    /** @param {number} time - epoch milliseconds. */
    function utcDayStart(time) {
      const date = new Date(time)
      return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
    }

    /** @param {number} time - epoch milliseconds. */
    function utcDateKey(time) {
      const date = new Date(time)
      const month = String(date.getUTCMonth() + 1).padStart(2, '0')
      const day = String(date.getUTCDate()).padStart(2, '0')
      return `${date.getUTCFullYear()}-${month}-${day}`
    }

    /**
     * Peak intervals from one day back to {@link LOOKAHEAD_DAYS} ahead, so an
     * off-peak moment always finds the following peak.
     * @param {number} now - epoch milliseconds.
     * @returns {{ start: number, end: number }[]} ascending intervals.
     */
    function peakWindowsAround(now) {
      const midnight = utcDayStart(now)
      const windows = []
      for (let dayOffset = -1; dayOffset <= LOOKAHEAD_DAYS; dayOffset += 1) {
        const dayStart = midnight + dayOffset * DAY
        const weekday = new Date(dayStart).getUTCDay()
        if (weekday === 0 || weekday === 6) continue
        if (HOLIDAYS.has(utcDateKey(dayStart))) continue
        for (const [from, to] of PEAK_WINDOWS) {
          windows.push({ start: dayStart + from * HOUR, end: dayStart + to * HOUR })
        }
      }
      return windows.sort((left, right) => left.start - right.start)
    }

    /**
     * Current rate period and the next change, from the browser clock.
     * @param {number} now - epoch milliseconds.
     * @returns {object} locale-independent view data.
     */
    function derive(now) {
      const windows = peakWindowsAround(now)
      let current = null
      let next = null
      for (const window of windows) {
        if (now >= window.start && now < window.end) current = window
        else if (window.start > now && (next === null || window.start < next.start)) next = window
      }
      const changeAt = current ? current.end : next ? next.start : null
      return {
        peak: current !== null,
        windowStart: current ? current.start : null,
        windowEnd: current ? current.end : null,
        nextStart: current ? null : next ? next.start : null,
        nextEnd: current ? null : next ? next.end : null,
        changeAt,
        minutesToChange: changeAt === null ? null : Math.ceil((changeAt - now) / MINUTE),
      }
    }

    /** Change detector for the shared snapshot; equal signatures skip a render. */
    function signature(state) {
      return [
        state.peak, state.windowStart, state.windowEnd, state.nextStart, state.nextEnd,
        state.changeAt, state.minutesToChange,
      ].join('|')
    }

    let snapshot = derive(Date.now())
    const listeners = new Set()

    /**
     * Recompute the snapshot and notify subscribers only when something visible moved.
     * @param {boolean} always - notify even when the signature is unchanged.
     */
    function refresh(always) {
      const next = derive(Date.now())
      if (!always && signature(next) === signature(snapshot)) return
      snapshot = next
      for (const listener of listeners) listener()
    }

    /** @param {() => void} listener - renders waiting on the snapshot. */
    function subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    }

    /** @returns {object} the current snapshot reference. */
    function getSnapshot() {
      return snapshot
    }

    /**
     * Countdown copy in the coarsest unit that still reads exact.
     * @param {number | null} minutes - whole minutes remaining.
     * @param {(key: string, params?: Record<string, unknown>) => string} t - translate seat.
     * @returns {string | null} duration copy, or null when nothing is scheduled.
     */
    function formatMinutes(minutes, t) {
      if (minutes === null) return null
      if (minutes <= 0) return t('duration.now')
      if (minutes >= 1440) {
        const days = Math.floor(minutes / 1440)
        const hours = Math.floor((minutes % 1440) / 60)
        return hours === 0 ? t('duration.d', { d: days }) : t('duration.dh', { d: days, h: hours })
      }
      const hours = Math.floor(minutes / 60)
      const rest = minutes % 60
      if (hours === 0) return t('duration.m', { m: rest })
      if (rest === 0) return t('duration.h', { h: hours })
      return t('duration.hm', { h: hours, m: rest })
    }

    /**
     * End of an interval, with its weekday when it lands on another local day,
     * so a window that crosses local midnight reads `22:00–seg. 01:00`.
     * @param {number} start - interval start, epoch milliseconds.
     * @param {number} end - interval end, epoch milliseconds.
     * @returns {string} local end reading.
     */
    function endReading(start, end) {
      const clock = clockFormatters()
      const crossesDay = clock.date.format(start) !== clock.date.format(end)
      return crossesDay ? clock.dayTime.format(end) : clock.time.format(end)
    }

    /**
     * Full explanation carried by the pill's native tooltip.
     * @param {object} state - snapshot.
     * @param {(key: string, params?: Record<string, unknown>) => string} t - translate seat.
     * @returns {string} multi-line tooltip text.
     */
    function tooltip(state, t) {
      const clock = clockFormatters()
      const remaining = formatMinutes(state.minutesToChange, t)
      const lines = [state.peak ? t('tip.peakHead') : t('tip.offHead')]
      if (state.peak) {
        lines.push(t('tip.currentWindow', {
          start: clock.time.format(state.windowStart),
          end: endReading(state.windowStart, state.windowEnd),
          zone: ZONE,
        }))
        if (remaining !== null) {
          lines.push(t('tip.endsAt', { time: clock.time.format(state.windowEnd), in: remaining }))
        }
      } else if (state.nextStart !== null) {
        lines.push(t('tip.nextWindow', {
          when: clock.dayTime.format(state.nextStart),
          end: endReading(state.nextStart, state.nextEnd),
          in: remaining ?? '',
        }))
      }
      lines.push(t('tip.utc'))
      const reference = state.windowStart ?? state.nextStart ?? Date.now()
      if (new Date(reference).getUTCFullYear() > 2026) lines.push(t('tip.staleHolidays'))
      return lines.join('\n')
    }

    /**
     * One-line label: the rate period, then the clock and countdown of the
     * change that ends it (peak) or starts the next one (off-peak).
     * @param {object} state - snapshot.
     * @param {(key: string, params?: Record<string, unknown>) => string} t - translate seat.
     * @returns {string} pill copy.
     */
    function pillLabel(state, t) {
      const clock = clockFormatters()
      const remaining = formatMinutes(state.minutesToChange, t)
      const status = state.peak ? t('status.peak') : t('status.off')
      if (remaining === null) return status
      if (state.peak) {
        return `${status} · ${t('peak.until', { clock: clock.time.format(state.windowEnd), in: remaining })}`
      }
      return `${status} · ${t('off.nextAt', { when: clock.dayTime.format(state.nextStart), in: remaining })}`
    }

    const PILL_BASE = {
      display: 'inline-flex',
      alignItems: 'center',
      gap: '6px',
      flex: '0 1 auto',
      minWidth: 0,
      maxWidth: '100%',
      padding: '1px 8px',
      border: 'none',
      borderRadius: 'var(--dsw-radius-sm)',
      fontFamily: 'inherit',
      fontSize: 'var(--dsh-content-font-size-secondary, 13px)',
      fontVariantNumeric: 'tabular-nums',
      lineHeight: 'calc(20px + var(--dsh-content-font-delta-secondary, 0px))',
      whiteSpace: 'nowrap',
      cursor: 'default',
      userSelect: 'none',
    }

    const LABEL_STYLE = {
      minWidth: 0,
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    }

    /**
     * One status pill: the rate period, plus the local clock and countdown of
     * the next change.
     * @param {{ t?: (key: string, params?: Record<string, unknown>) => string }} props - locale seat.
     * @returns {import('react').ReactElement} the pill.
     */
    function PeakHoursPill(props) {
      const t = translateWith(props.t)
      const state = React.useSyncExternalStore(subscribe, getSnapshot)
      const peak = state.peak
      const detail = tooltip(state, t)
      return h('span', {
        'data-peak-hours': peak ? 'peak' : 'off-peak',
        style: {
          ...PILL_BASE,
          color: peak
            ? 'var(--dsw-alias-label-primary)'
            : 'var(--dsw-alias-label-tertiary)',
          background: peak ? 'var(--dsw-alias-state-warn-tertiary)' : 'transparent',
        },
        title: detail,
        'aria-label': detail,
      },
        h('span', {
          'aria-hidden': true,
          style: {
            flex: 'none',
            width: '6px',
            height: '6px',
            borderRadius: '999px',
            background: peak
              ? 'var(--dsw-alias-state-warn-primary)'
              : 'var(--dsw-alias-label-tertiary)',
          },
        }),
        h('span', { style: LABEL_STYLE }, pillLabel(state, t)),
      )
    }

    const NOTICE_STYLE = {
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      boxSizing: 'border-box',
      /* The host's sibling composer panels subtract their clearance and insets. */
      width: 'calc(100% - 2 * var(--dsh-composer-side-clearance) - 4 * var(--dsh-composer-dock-inset))',
      maxWidth: 'calc(var(--dsh-composer-card-max-width) - 4 * var(--dsh-composer-dock-inset))',
      margin: '0 auto',
      padding: '4px 10px',
      borderRadius: 'var(--dsw-radius-md)',
      color: 'var(--dsw-alias-label-primary)',
      fontSize: 'var(--dsh-content-font-size-secondary, 13px)',
      lineHeight: '18px',
    }

    const NOTICE_TEXT_STYLE = {
      flex: '1 1 auto',
      minWidth: 0,
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    }

    const NOTICE_ACTION_STYLE = {
      flex: 'none',
      height: '24px',
      padding: '0 10px',
      border: '1px solid var(--dsw-alias-border-l3)',
      borderRadius: 'var(--dsw-radius-sm)',
      background: 'transparent',
      color: 'var(--dsw-alias-label-primary)',
      fontFamily: 'inherit',
      fontSize: '12px',
      fontWeight: 500,
      lineHeight: '22px',
      whiteSpace: 'nowrap',
      cursor: 'pointer',
    }

    /** Hover and focus feedback for the notice control; the class name is plugin-only. */
    const NOTICE_CSS = `
.dsh-peak-hours-run:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-peak-hours-run:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 1px; }
.dsh-peak-hours-run:disabled { opacity: 0.6; cursor: default; }
`

    /**
     * Peak notice above the composer card: new turns wait for off-peak, and
     * this control releases the window for an urgent message, or re-arms the
     * pause once the window was released.
     * @param {object} props - InputZone (`session`, `input`) plus the locale seat.
     * @returns {import('react').ReactElement | null} the notice, or null when it does not apply.
     */
    function createPeakPauseNotice(ctx) {
      return function PeakPauseNotice(props) {
        const t = translateWith(props.t)
        const state = React.useSyncExternalStore(subscribe, getSnapshot)
        const [pending, setPending] = React.useState(false)
        const [failed, setFailed] = React.useState(null)
        const sessionId = props.session?.sessionId
        const released = releasedUntil > Date.now()

        React.useEffect(() => {
          if (failed !== null) setFailed(null)
        }, [state.changeAt])

        if (!state.peak) return null

        const command = (line, onDone) => {
          if (pending || sessionId === undefined) return
          setPending(true)
          setFailed(null)
          Promise.resolve()
            .then(() => ctx.remote.commands.execute(sessionId, line, []))
            .then((result) => {
              const outcome = result?.value?.result
              if (result?.ok !== true || result?.value == null || outcome?.kind === 'error') {
                setFailed(true)
                return
              }
              onDone()
            })
            .catch(() => { setFailed(true) })
            .finally(() => { setPending(false) })
        }

        const releaseNow = () => command('/peak now', () => { rememberReleased(state.windowEnd ?? 0) })
        const pauseAgain = () => command('/peak hold', () => { rememberReleased(0) })

        const label = t('pause.title')
        const body = released
          ? t('pause.released', { clock: clockFormatters().time.format(state.windowEnd) })
          : t('pause.body')
        const action = released ? pauseAgain : releaseNow
        const actionLabel = released ? t('pause.rehold') : t('pause.release')
        const actionHint = released ? t('pause.reholdHint') : t('pause.releaseHint')

        return h('div', {
          'data-peak-hours-notice': released ? 'released' : 'paused',
          style: {
            ...NOTICE_STYLE,
            background: released
              ? 'var(--dsw-alias-interactive-bg-hover)'
              : 'var(--dsw-alias-state-warn-tertiary)',
          },
        },
          h('style', { key: 'css' }, NOTICE_CSS),
          h('span', {
            key: 'dot',
            'aria-hidden': true,
            style: {
              flex: 'none', width: '6px', height: '6px', borderRadius: '999px',
              background: released
                ? 'var(--dsw-alias-label-tertiary)'
                : 'var(--dsw-alias-state-warn-primary)',
            },
          }),
          h('span', {
            key: 'text',
            style: NOTICE_TEXT_STYLE,
            role: failed === true ? 'alert' : 'status',
            'aria-live': failed === true ? 'assertive' : 'polite',
          },
            h('strong', { style: { fontWeight: 500 } }, `${label}: `),
            failed === true
              ? (released ? t('pause.holdFailed') : t('pause.failed'))
              : body,
          ),
          h('button', {
            key: 'action',
            type: 'button',
            className: 'dsh-peak-hours-run',
            disabled: pending || sessionId === undefined,
            title: actionHint,
            'aria-label': `${actionLabel} — ${actionHint}`,
            onClick: action,
            style: NOTICE_ACTION_STYLE,
          }, pending ? t('pause.releasing') : actionLabel),
        )
      }
    }

    /** Client services the rate surfaces need; the pause notice waits for the remote services separately. */
    const inject = ['locale', 'slots']

    /**
     * Register the dictionaries, the shared clock, and both composer entries.
     * @param {import('@deepseek-ai/cordis').Context} ctx - client root context.
     */
    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { en, pt }), 'peak-hours: dictionaries')
      ctx.effect(() => {
        refresh(true)
        const timer = setInterval(() => refresh(false), 20_000)
        return () => clearInterval(timer)
      }, 'peak-hours: clock')
      // Keep every open tab's release notice in step with the stored mirror.
      ctx.effect(() => {
        if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined
        const onStorage = (event) => {
          if (event.key !== RELEASED_KEY) return
          releasedUntil = readReleased()
          refresh(true)
        }
        window.addEventListener('storage', onStorage)
        return () => window.removeEventListener('storage', onStorage)
      }, 'peak-hours: release sync')
      ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
        name: 'conversation.composer.dock',
        id: 'peak-hours',
        order: 5,
        locale: NS,
      }, PeakHoursPill))
      // The pause control needs the Host command channel; without it the rate
      // pill above still works and this entry simply never appears.
      ctx.inject(['remote', 'remote.commands'], (scope) => {
        scope.slots.inject('conversation.input.dock', () => scope.slots.register({
          name: 'conversation.input.dock',
          id: 'peak-hours-pause',
          order: 5,
          locale: NS,
        }, createPeakPauseNotice(scope)))
      })
    }

    return { inject, apply }
  },
})
