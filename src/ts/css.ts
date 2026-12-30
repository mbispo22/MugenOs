import controlsStyles from '../css/components/controls.css?raw';
import appHeaderStyles from '../css/components/app-header.css?raw';
import sceneStyles from '../css/components/scene.css?raw';
import homeStyles from '../css/components/home.css?raw';
import projectsStyles from '../css/components/projects.css?raw';
import repositorySidebarStyles from '../css/components/repository-sidebar.css?raw';
import notificationsStyles from '../css/components/notifications.css?raw';
import updateBannerStyles from '../css/components/update-banner.css?raw';
import terminalPanelStyles from '../css/components/terminal-panel.css?raw';
import xtermStyles from '@xterm/xterm/css/xterm.css?raw';
import financeStyles from '../css/components/finance.css?raw';
import radarStyles from '../css/components/radar.css?raw';
import habitsStyles from '../css/components/habits.css?raw';
import alarmsStyles from '../css/components/alarms.css?raw';
import alarmScreenStyles from '../css/components/alarm-screen.css?raw';
import devotionalStyles from '../css/components/devotional.css?raw';
import markdownStyles from '../css/components/markdown.css?raw';
import commandPaletteStyles from '../css/components/command-palette.css?raw';
import settingsStyles from '../css/components/settings.css?raw';
import fileViewerStyles from '../css/components/file-viewer.css?raw';

function createSheet(css: string): CSSStyleSheet {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  return sheet;
}

export const controlsSheet = createSheet(controlsStyles);
export const appHeaderSheet = createSheet(appHeaderStyles);
export const sceneSheet = createSheet(sceneStyles);
export const homeSheet = createSheet(homeStyles);
export const projectsSheet = createSheet(projectsStyles);
export const repositorySidebarSheet = createSheet(repositorySidebarStyles);
export const fileViewerSheet = createSheet(fileViewerStyles);
export const markdownSheet = createSheet(markdownStyles);
export const notificationsSheet = createSheet(notificationsStyles);
export const updateBannerSheet = createSheet(updateBannerStyles);
export const terminalPanelSheet = createSheet(terminalPanelStyles);
export const financeSheet = createSheet(financeStyles);
export const radarSheet = createSheet(radarStyles);
export const habitsSheet = createSheet(habitsStyles);
export const alarmsSheet = createSheet(alarmsStyles);
export const alarmScreenSheet = createSheet(alarmScreenStyles);
export const commandPaletteSheet = createSheet(commandPaletteStyles);
export const settingsSheet = createSheet(settingsStyles);
export const devotionalSheet = createSheet(devotionalStyles);
export const xtermSheet = createSheet(xtermStyles);
