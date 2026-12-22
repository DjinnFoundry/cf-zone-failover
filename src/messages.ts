export type Locale = 'en' | 'es';

export type Alert = 'stale-lists' | 'both-blocked' | 'reserve-unhealthy';

/** What the messages need to know about the deployment. */
export interface MessageContext {
  /** The site's public hostnames. */
  hosts: readonly string[];
  fallbackHost: string;
  healthUrl: string;
  blocklistName: string;
  /** Workers whose Custom Domains move: a deploy of them fails while the reserve is active. */
  workers: readonly string[];
}

export interface Messages {
  reason: {
    staleLists: string;
    bothBlocked: (zoneBy: string, reserveBy: string) => string;
    alreadyActive: (by: string) => string;
    reserveDown: (by: string) => string;
    blocked: (by: string) => string;
    noBlock: string;
    reserveBlocked: (by: string) => string;
    freeFor: (minutes: number) => string;
    waiting: (minutes: number, needed: number) => string;
  };
  alert: Record<Alert, string>;
  subject: {
    observe: string;
    problem: string;
    activated: string;
    deactivated: string;
    maintenance: string;
    failing: string;
    listsRecovered: string;
  };
  body: {
    activated: string;
    deactivated: string;
    failing: (error: string) => string;
    /** The lists are fresh again after a stale-lists alert. */
    listsRecovered: (o: { staleMs: number; ageMs: Record<string, number | null>; runbook?: string }) => string;
    details: (o: { reason: string; zoneIps: string[]; reserveIps: string[]; mode: string; runbook?: string }) => string;
  };
  change: {
    recreated: (host: string) => string;
    reactivated: (host: string, status: string) => string;
    txtAdded: (name: string) => string;
    txtRemoved: (name: string) => string;
    restored: (host: string) => string;
    targetCreated: (name: string) => string;
    pagesRevalidated: (host: string, status: string) => string;
    movedToReserve: (host: string, fallbackHost: string) => string;
  };
}

const minutes = (ms: number) => Math.round(ms / 60_000);

/** `37 min`, `8 h 5 min`. */
const duration = (ms: number) => {
  const m = minutes(ms);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};

/** The recovery notice: a sentence, then one line per list; only the words are translated. */
const listsRecoveredWith =
  (o: { intro: (stale: string) => string; age: (minutes: number) => string; unreadable: string }): Messages['body']['listsRecovered'] =>
  ({ staleMs, ageMs, runbook }) =>
    `${o.intro(duration(staleMs))}\n\n` +
    Object.entries(ageMs)
      .map(([isp, age]) => `${isp}: ${age === null ? o.unreadable : o.age(minutes(age))}`)
      .join('\n') +
    (runbook ? `\nRunbook: ${runbook}` : '');

/** The details block shared by every alert; only the labels are translated. */
const detailsWith =
  (labels: { zoneIps: string; reserveIps: string; mode: string }): Messages['body']['details'] =>
  ({ reason, zoneIps, reserveIps, mode, runbook }) =>
    `${reason}.\n\n${labels.zoneIps}: ${zoneIps.join(', ')}\n${labels.reserveIps}: ${reserveIps.join(', ')}\n${labels.mode}: ${mode}` +
    (runbook ? `\nRunbook: ${runbook}` : '');

const en = (c: MessageContext): Messages => {
  const hosts = c.hosts.join(', ');
  const workers = c.workers.join(', ');
  return {
    reason: {
      staleLists: `${c.blocklistName} lists are stale or unreadable`,
      bothBlocked: (zoneBy, reserveBy) => `zone blocked (${zoneBy}) and reserve too (${reserveBy})`,
      alreadyActive: (by) => `zone blocked (${by}), reserve already active`,
      reserveDown: (by) => `zone blocked (${by}) but the reserve does not answer`,
      blocked: (by) => `zone blocked by ${by}`,
      noBlock: 'no block',
      reserveBlocked: (by) => `zone free and reserve blocked (${by})`,
      freeFor: (m) => `zone free for ${m} min`,
      waiting: (m, needed) => `zone free for ${m} min, waiting for ${needed}`,
    },
    alert: {
      'stale-lists': `The ${c.blocklistName} lists are stale or unreadable: the guard decides nothing until they are back.`,
      'both-blocked': `The primary zone and the reserve (${c.fallbackHost}) are blocked at the same time: the reserve is no use. Find another way out by hand.`,
      'reserve-unhealthy': `${hosts}: blocked, but ${c.healthUrl} does not answer 200: a broken reserve is not activated. Check the reserve Worker and the custom hostnames.`,
    },
    subject: {
      observe: '[observe] ',
      problem: 'problem',
      activated: 'reserve ACTIVATED',
      deactivated: 'reserve deactivated',
      maintenance: 'reserve maintenance',
      failing: 'failing',
      listsRecovered: 'lists recovered',
    },
    body: {
      activated:
        `${hosts}: now served from ${c.fallbackHost}.` +
        (workers ? `\n\nDo not deploy ${workers} until the guard reports the way back: the deploy would fail recreating its Custom Domains.` : ''),
      deactivated:
        `${hosts}: back on the zone.` + (workers ? `\n\nIf someone deployed ${workers} while the reserve was active, that deploy failed: run it again.` : ''),
      failing: (error) => `Three runs in a row failed. The last one:\n\n${error}`,
      listsRecovered: listsRecoveredWith({
        intro: (stale) => `The ${c.blocklistName} lists are fresh again after ${stale} stale or unreadable: the guard decides again.`,
        age: (m) => `updated ${m} min ago`,
        unreadable: 'unreadable',
      }),
      details: detailsWith({ zoneIps: 'Watched zone IPs', reserveIps: 'Watched reserve IPs', mode: 'Mode' }),
    },
    change: {
      recreated: (h) => `custom hostname ${h} recreated`,
      reactivated: (h, s) => `custom hostname ${h} reactivated from ${s}`,
      txtAdded: (n) => `TXT ${n} added`,
      txtRemoved: (n) => `stale TXT ${n} removed`,
      restored: (h) => `${h} was not served from the zone: put back`,
      targetCreated: (n) => `${n} created`,
      pagesRevalidated: (h, status) => `Pages domain ${h} was ${status}: validation retried`,
      movedToReserve: (h, f) => `${h} now served from ${f}`,
    },
  };
};

const es = (c: MessageContext): Messages => {
  const hosts = c.hosts.join(', ');
  const workers = c.workers.join(', ');
  return {
    reason: {
      staleLists: `listas de ${c.blocklistName} viejas o ilegibles`,
      bothBlocked: (zoneBy, reserveBy) => `zona bloqueada (${zoneBy}) y reserva también (${reserveBy})`,
      alreadyActive: (by) => `zona bloqueada (${by}), reserva ya activa`,
      reserveDown: (by) => `zona bloqueada (${by}) pero la reserva no responde`,
      blocked: (by) => `zona bloqueada por ${by}`,
      noBlock: 'sin bloqueo',
      reserveBlocked: (by) => `zona libre y reserva bloqueada (${by})`,
      freeFor: (m) => `zona libre desde hace ${m} min`,
      waiting: (m, needed) => `zona libre desde hace ${m} min, se espera a ${needed}`,
    },
    alert: {
      'stale-lists': `Las listas de ${c.blocklistName} están viejas o no se pueden leer: el vigía no decide nada hasta que vuelvan.`,
      'both-blocked': `Están bloqueadas a la vez las IPs de la zona principal y las de la reserva (${c.fallbackHost}): la reserva no sirve. Hay que buscar otra salida a mano.`,
      'reserve-unhealthy': `${hosts}: bloqueado, pero ${c.healthUrl} no responde 200: no se activa una reserva rota. Revisa el Worker de reserva y los custom hostnames.`,
    },
    subject: {
      observe: '[observación] ',
      problem: 'problema',
      activated: 'reserva ACTIVADA',
      deactivated: 'reserva desactivada',
      maintenance: 'mantenimiento de la reserva',
      failing: 'falla',
      listsRecovered: 'listas recuperadas',
    },
    body: {
      activated:
        `${hosts}: sirve ahora desde ${c.fallbackHost}.` +
        (workers ? `\n\nNo despliegues ${workers} hasta que el vigía avise de la vuelta: el deploy fallaría al recrear los Custom Domains.` : ''),
      deactivated:
        `${hosts}: vuelve a su zona.` + (workers ? `\n\nSi alguien desplegó ${workers} con la reserva activa, ese deploy falló: relánzalo.` : ''),
      failing: (error) => `Tres pasadas seguidas con error. La última:\n\n${error}`,
      listsRecovered: listsRecoveredWith({
        intro: (stale) => `Las listas de ${c.blocklistName} vuelven a estar al día tras ${stale} viejas o ilegibles: el vigía vuelve a decidir.`,
        age: (m) => `actualizada hace ${m} min`,
        unreadable: 'ilegible',
      }),
      details: detailsWith({ zoneIps: 'IPs de la zona vigiladas', reserveIps: 'IPs de la reserva vigiladas', mode: 'Modo' }),
    },
    change: {
      recreated: (h) => `custom hostname ${h} recreado`,
      reactivated: (h, s) => `custom hostname ${h} reactivado desde ${s}`,
      txtAdded: (n) => `TXT ${n} añadido`,
      txtRemoved: (n) => `TXT ${n} viejo borrado`,
      restored: (h) => `${h} no servía desde la zona: repuesto`,
      targetCreated: (n) => `${n} creado`,
      pagesRevalidated: (h, status) => `dominio de Pages ${h} estaba ${status}: validación relanzada`,
      movedToReserve: (h, f) => `${h} sirve ahora desde ${f}`,
    },
  };
};

export const LOCALES: Record<Locale, (c: MessageContext) => Messages> = { en, es };
