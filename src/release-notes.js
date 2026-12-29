import {releaseNotes} from '../shared/release-notes.mjs';
import {tr,language,locale} from './i18n.js';

/** The notes are written in both languages beside each other, so only the headings use tr(). */
export function releaseNotesModal({openModal,modalHead,esc,refreshIcons}){
  const labels={new:tr('New'),improved:tr('Improved'),fixed:tr('Fixed'),note:tr('Note')},lang=language()==='th'?'th':'en';
  const day=date=>date?new Date(date+'T12:00:00').toLocaleDateString(locale(),{dateStyle:'medium'}):'';
  openModal(`${modalHead('audio-lines',tr('Release notes'),tr('What changed in each version of Seruli.'))}<div class="release-notes">${releaseNotes.map((release,index)=>`<details class="release" ${index?'':'open'}><summary><strong>v${esc(release.version)}</strong><small>${esc(day(release.date))}</small></summary><ul>${release.items.map(entry=>`<li><span class="release-tag ${entry.type}">${esc(labels[entry.type])}</span><span>${esc(entry[lang])}</span></li>`).join('')}</ul></details>`).join('')}</div><div class="modal-footer"><button type="button" class="button primary close-modal">${tr('Got it')}</button></div>`);
  refreshIcons?.();
}
