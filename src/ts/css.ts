import controlsStyles from '../css/components/controls.css?raw';
import appHeaderStyles from '../css/components/app-header.css?raw';
import appSidebarStyles from '../css/components/app-sidebar.css?raw';
import sceneStyles from '../css/components/scene.css?raw';
import homeStyles from '../css/components/home.css?raw';
import projectCardStyles from '../css/components/project-card.css?raw';
import projectsListStyles from '../css/components/projects-list.css?raw';
import addProjectFormStyles from '../css/components/add-project-form.css?raw';
import projectStatsStyles from '../css/components/project-stats.css?raw';
import editProjectModalStyles from '../css/components/edit-project-modal.css?raw';
import repositorySidebarStyles from '../css/components/repository-sidebar.css?raw';
import updateBannerStyles from '../css/components/update-banner.css?raw';
import terminalPanelStyles from '../css/components/terminal-panel.css?raw';
import xtermStyles from '@xterm/xterm/css/xterm.css?raw';
import financeStyles from '../css/components/finance.css?raw';
import radarStyles from '../css/components/radar.css?raw';
import alarmsStyles from '../css/components/alarms.css?raw';
import alarmScreenStyles from '../css/components/alarm-screen.css?raw';
import markdownStyles from '../css/components/markdown.css?raw';
import settingsStyles from '../css/components/settings.css?raw';
import fileViewerStyles from '../css/components/file-viewer.css?raw';

function createSheet(css: string): CSSStyleSheet {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  return sheet;
}

export const controlsSheet = createSheet(controlsStyles);
export const appHeaderSheet = createSheet(appHeaderStyles);
export const appSidebarSheet = createSheet(appSidebarStyles);
export const sceneSheet = createSheet(sceneStyles);
export const homeSheet = createSheet(homeStyles);
export const projectCardSheet = createSheet(projectCardStyles);
export const projectsListSheet = createSheet(projectsListStyles);
export const addProjectFormSheet = createSheet(addProjectFormStyles);
export const projectStatsSheet = createSheet(projectStatsStyles);
export const editProjectModalSheet = createSheet(editProjectModalStyles);
export const repositorySidebarSheet = createSheet(repositorySidebarStyles);
export const fileViewerSheet = createSheet(fileViewerStyles);
export const markdownSheet = createSheet(markdownStyles);
export const updateBannerSheet = createSheet(updateBannerStyles);
export const terminalPanelSheet = createSheet(terminalPanelStyles);
export const financeSheet = createSheet(financeStyles);
export const radarSheet = createSheet(radarStyles);
export const alarmsSheet = createSheet(alarmsStyles);
export const alarmScreenSheet = createSheet(alarmScreenStyles);
export const settingsSheet = createSheet(settingsStyles);
export const xtermSheet = createSheet(xtermStyles);
