import { alarmName, formatTime, openAlarmScreen } from './alarm-clock.ts';
import { SOUND_NAMES, playSound, soundLabel, type SoundName } from './alarm-sound.ts';
import { alarmStore, type Alarm, type AlarmData } from './alarm-store.ts';
import './calm-galaxy.ts';
import { alarmsSheet, controlsSheet } from './css.ts';
import { button, deleteButton, el, onShortcut, onSubmit, revealFromHash, trySave } from './dom.ts';
import { icon } from './icons.ts';

/** A semana começa na segunda. Os números são os de Date.getDay(). */
const WEEK = [
  { day: '1', letter: 'S', short: 'Seg', name: 'Segunda-feira' },
  { day: '2', letter: 'T', short: 'Ter', name: 'Terça-feira' },
  { day: '3', letter: 'Q', short: 'Qua', name: 'Quarta-feira' },
  { day: '4', letter: 'Q', short: 'Qui', name: 'Quinta-feira' },
  { day: '5', letter: 'S', short: 'Sex', name: 'Sexta-feira' },
  { day: '6', letter: 'S', short: 'Sáb', name: 'Sábado' },
  { day: '0', letter: 'D', short: 'Dom', name: 'Domingo' }
];
const PREVIEW = 4000;

function describeDays(days: string): string {
  const chosen = WEEK.filter(({ day }) => days.includes(day));
  const key = chosen.map(({ day }) => day).join('');
  const known: Record<string, string> = { '': 'Alarme único', 1234560: 'Todos os dias', 12345: 'Seg a Sex', 60: 'Fim de semana' };
  return known[key] ?? chosen.map(({ short }) => short).join(', ');
}

/** Tempo que falta, arredondado para cima: às 06:59:30, falta 1min para as 07:00. */
function countdown(at: number): string {
  const minutes = Math.max(1, Math.ceil((at - Date.now()) / 60_000));
  const [days, hours, rest] = [Math.floor(minutes / 1440), Math.floor(minutes / 60) % 24, minutes % 60];
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return rest > 0 ? `${hours}h ${rest}min` : `${hours}h`;
  return `${rest}min`;
}

/** Os sete dias, para marcar e desmarcar. `onChange` recebe os dias marcados. */
function dayPicker(days: string, onChange: (days: string) => unknown): HTMLElement {
  const group = el('div', 'days', ...WEEK.map(({ day, letter, name }) => {
    const item = button(letter, () => onChange(days.includes(day) ? days.replace(day, '') : days + day), 'day');
    item.dataset.day = day;
    item.title = name;
    item.setAttribute('aria-label', name);
    item.setAttribute('aria-pressed', String(days.includes(day)));
    return item;
  }));
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Dias da semana');
  return group;
}

class AlarmsPage extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private formSlot = el('div');
  private list = el('div', 'list');
  private next = el('aside', 'next');
  private countdown = el('div', 'countdown');
  private stopPreview?: () => void;

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, alarmsSheet];
    const add = button('Novo alarme', () => this.openForm(), 'btn add', 'plus');
    add.append(el('kbd', '', 'N'));
    add.setAttribute('aria-keyshortcuts', 'N');
    this.next.setAttribute('aria-label', 'Próximo alarme');
    this.root.append(document.createElement('calm-galaxy'),
      el('div', 'columns', el('div', 'main', this.formSlot, this.list, add), this.next));
    this.render();
    alarmStore.addEventListener('change', () => this.render());
    setInterval(() => this.renderCountdown(), 1000);
    revealFromHash(this.root);
    onShortcut({ N: () => this.openForm(), F: openAlarmScreen });
  }

  private render() {
    // Refazer a lista tiraria o foco de quem usa o teclado
    const focused = this.root.activeElement as HTMLElement | null;
    const place = focused?.closest<HTMLElement>('.card')?.dataset.id;
    const control = focused?.dataset.day ? `[data-day="${focused.dataset.day}"]` : '.switch';

    const alarms = alarmStore.getAll();
    this.list.replaceChildren(...alarms.length > 0
      ? alarms.map(alarm => this.renderAlarm(alarm))
      : [el('div', 'empty', 'Nenhum alarme ainda.')]);
    this.renderNext();
    if (place) this.list.querySelector<HTMLElement>(`.card[data-id="${place}"] ${control}`)?.focus();
  }

  private renderAlarm(alarm: Alarm): HTMLElement {
    const toggle = el('input', 'switch');
    toggle.type = 'checkbox';
    toggle.checked = alarm.enabled;
    toggle.setAttribute('role', 'switch');
    toggle.setAttribute('aria-label', `${alarmName(alarm)}, ${alarm.time}`);
    toggle.addEventListener('change', async () => {
      if (!await trySave(() => alarmStore.setEnabled(alarm.id, toggle.checked))) this.render();
    });
    const details = [describeDays(alarm.days)];
    if (alarm.snoozedUntil) details.push(`adiado para ${formatTime(alarm.snoozedUntil)}`);

    const card = el('article', alarm.enabled ? 'card' : 'card off',
      el('div', 'top',
        el('span', 'badge', icon('alarm-clock', 24)),
        el('time', 'hour', alarm.time),
        el('div', 'title', el('h2', '', alarmName(alarm)), el('p', '', details.join(', '))),
        toggle),
      dayPicker(alarm.days, days => trySave(() => alarmStore.update(alarm.id, { days }))),
      el('div', 'bottom',
        el('p', 'sound', icon('volume-2', 15), `Som: ${soundLabel(alarm.sound)}, volume ${alarm.volume}%`),
        el('div', 'actions',
          button('Editar', () => this.openForm(alarm), 'btn btn-small', 'pencil'),
          deleteButton(() => trySave(() => alarmStore.remove(alarm.id))))));
    card.dataset.id = alarm.id;
    return card;
  }

  private renderNext() {
    const next = alarmStore.getNext();
    const open = button('Tela cheia', openAlarmScreen, 'btn btn-primary full', 'maximize');
    open.append(el('kbd', '', 'F'));
    open.setAttribute('aria-keyshortcuts', 'F');
    const label = el('p', 'label', icon('bell', 15), 'Próximo alarme');
    this.next.replaceChildren(label, ...next
      ? [
        el('time', 'hour', formatTime(next.at)),
        el('p', 'name', alarmName(next.alarm)),
        el('p', '', `${describeDays(next.alarm.days)}, som ${soundLabel(next.alarm.sound)}`),
        el('hr'),
        el('p', '', 'em'),
        this.countdown
      ]
      : [el('p', 'none', 'Nenhum alarme ligado.')],
      open,
      el('p', 'note', 'Com a tela cheia aberta, o computador não dorme sozinho.'));
    this.renderCountdown();
  }

  private renderCountdown() {
    const next = alarmStore.getNext();
    const text = next ? countdown(next.at) : '';
    if (this.countdown.textContent !== text) this.countdown.textContent = text;
  }

  private closeForm() {
    this.stopPreview?.();
    this.stopPreview = undefined;
    this.formSlot.replaceChildren();
  }

  private openForm(alarm?: Alarm) {
    this.closeForm();
    const form = el('form', 'panel');
    form.autocomplete = 'off';
    const field = <T extends HTMLElement>(id: string, label: string, input: T): T => {
      input.id = id;
      const text = el('label', '', label);
      text.htmlFor = id;
      form.append(el('div', 'form-group', text, input));
      return input;
    };
    const time = field('time', 'Hora', el('input'));
    time.type = 'time';
    time.required = true;
    time.value = alarm?.time ?? '07:00';
    const name = field('name', 'Nome (opcional)', el('input'));
    name.maxLength = 40;
    name.value = alarm?.name ?? '';

    let days = alarm?.days ?? '';
    const daysSlot = el('div', 'form-group');
    const renderDays = (focus?: string) => {
      daysSlot.replaceChildren(
        el('span', 'field-label', `Dias: ${describeDays(days).toLowerCase()}`),
        dayPicker(days, chosen => {
          const changed = WEEK.find(({ day }) => days.includes(day) !== chosen.includes(day))!.day;
          days = chosen;
          renderDays(changed);
        }));
      if (focus) daysSlot.querySelector<HTMLElement>(`[data-day="${focus}"]`)?.focus();
    };
    renderDays();
    form.append(daysSlot);

    const sound = field('sound', 'Som', el('select', '', ...SOUND_NAMES.map(value => {
      const option = el('option', '', soundLabel(value));
      option.value = value;
      return option;
    })));
    sound.value = alarm?.sound ?? 'suave';
    const volume = field('volume', '', el('input'));
    volume.type = 'range';
    volume.min = '10';
    volume.max = '100';
    volume.step = '5';
    volume.value = String(alarm?.volume ?? 70);
    const volumeLabel = volume.previousElementSibling!;
    const showVolume = () => { volumeLabel.textContent = `Volume: ${volume.value}%`; };
    showVolume();
    volume.addEventListener('input', showVolume);

    const save = el('button', 'btn btn-primary', 'Salvar');
    save.type = 'submit';
    form.append(el('div', 'form-actions',
      button('Ouvir', () => this.preview(sound.value as SoundName, Number(volume.value)), 'btn listen', 'volume-2'),
      button('Cancelar', () => this.closeForm(), 'btn'),
      save));

    onSubmit(form, async () => {
      if (!form.reportValidity()) return;
      const data: AlarmData = {
        time: time.value, name: name.value.trim(), days, sound: sound.value as SoundName, volume: Number(volume.value)
      };
      if (await trySave(() => alarm ? alarmStore.update(alarm.id, data) : alarmStore.add(data))) this.closeForm();
    });
    form.addEventListener('keydown', event => { if (event.key === 'Escape') this.closeForm(); });
    this.formSlot.replaceChildren(form);
    form.scrollIntoView({ block: 'nearest' });
    time.focus();
  }

  private preview(sound: SoundName, volume: number) {
    this.stopPreview?.();
    const stop = playSound(sound, volume, 0.3);
    this.stopPreview = stop;
    setTimeout(stop, PREVIEW);
  }
}
customElements.define('alarms-page', AlarmsPage);
