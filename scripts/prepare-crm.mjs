import {readFileSync,writeFileSync} from 'node:fs';
export function prepareCrm(){
 const file='dist/admin.html';let html=readFileSync(file,'utf8');
 const section='<!--CRM_ADMIN_START-->'+readFileSync('scripts/templates/crm-admin.html','utf8')+'<!--CRM_ADMIN_END-->';
 if(html.includes('<!--CRM_ADMIN_START-->'))html=html.replace(/<!--CRM_ADMIN_START-->[\s\S]*?<!--CRM_ADMIN_END-->/,()=>section);
 else html=html.replace('</main>',section+'</main>');
 const guide='<!--CRM_MODEL_GUIDE_START-->'+readFileSync('scripts/templates/crm-model-guide.html','utf8')+'<!--CRM_MODEL_GUIDE_END-->';
 if(html.includes('<!--CRM_MODEL_GUIDE_START-->'))html=html.replace(/<!--CRM_MODEL_GUIDE_START-->[\s\S]*?<!--CRM_MODEL_GUIDE_END-->/,()=>guide);
 else html=html.replace('<section id="ajuda" class="view" hidden aria-label="Como usar">','<section id="ajuda" class="view" hidden aria-label="Como usar">'+guide);
 if(!html.includes('href="crm-admin.css"'))html=html.replace('</head>','<link rel="stylesheet" href="crm-admin.css"></head>');
 writeFileSync(file,html);
}
