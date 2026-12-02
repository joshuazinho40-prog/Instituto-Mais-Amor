import {intakeOptions as options} from './intake-options.js';
export function parseIntakeAnswers(value){try{const parsed=typeof value==='string'?JSON.parse(value):value;return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:{};}catch{return {};}}
export function intakeValue(key,value){const labels=options[options.fieldOptions[key]]||{};return Array.isArray(value)?value.map(v=>labels[v]||String(v)).join(', '):labels[value]||String(value??'');}
export function intakeSummary(row){const answers=parseIntakeAnswers(row.dados_formulario),keys=['apoio_principal','areas_interesse','formas_ajuda','tipo_parceria','assunto','frequencia_voluntariado'];return keys.filter(key=>answers[key]).map(key=>intakeValue(key,answers[key])).join(' · ');}
export function appendIntakeAnswers(target,value){const answers=parseIntakeAnswers(value),entries=Object.entries(answers);if(!entries.length){const message=document.createElement('p');message.textContent='Este cadastro não tem respostas adicionais registradas.';target.append(message);return;}const list=document.createElement('dl');list.className='intake-answer-list';for(const[key,value]of entries){const group=document.createElement('div'),title=document.createElement('dt'),text=document.createElement('dd');title.textContent=options.fieldLabels[key]||key;text.textContent=intakeValue(key,value)||'Não informado';group.append(title,text);list.append(group);}target.append(list);}
export const intakeProfiles=options.profiles;
export const intakeChannels=options.channels;
export const intakeContactTimes=options.contactTimes;

const profileNames={acolhimento:'Pedido de apoio',voluntariado:'Candidatura de voluntariado',ajudante:'Ajuda ou doação',parcerias:'Parceria',contato:'Contato geral'};
export function intakeProfileLabel(row){return profileNames[row.tipo]||'Registro interno';}

export function intakeMessageHighlight(row){
 if(!row)return null;
 const original=typeof row.mensagem==='string'?row.mensagem.trim():'';
 const answers=parseIntakeAnswers(row.dados_formulario);
 const message=original||(typeof answers.motivacao==='string'?answers.motivacao.trim():'');
 if(!message)return null;
 const block=document.createElement('section'),label=document.createElement('h3'),text=document.createElement('strong');
 block.className='intake-message-highlight';
 label.textContent=original?'Mensagem enviada':'Motivação informada';
 text.textContent=message;
 block.append(label,text);
 return block;
}
