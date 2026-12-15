import {expect, it} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import TaskEditor from './components/TaskEditor';
import {type Task} from './engine';

const actions={categories:[],close:()=>{},onSave:()=>{},onDelete:()=>{}};
it('shows the actual deadline when its scheduled work day differs',()=>{
 const task:Task={id:'deadline',title:'Submit application',scheduled:'2026-12-14',original:'2026-12-14',due:'2026-12-18',deadline:true,category:'',notes:'',carry:true,important:false,order:1};
 const html=renderToStaticMarkup(<TaskEditor {...actions} editor={{task,date:task.scheduled}}/>);
 expect(html).toMatch(/type="date"[^>]*value="2026-12-18"/);
});
it('prevents saving a task with only whitespace',()=>{
 const task:Task={id:'blank',title:'   ',scheduled:'2026-12-14',original:'2026-12-14',category:'',notes:'',carry:true,important:false,order:1};
 const html=renderToStaticMarkup(<TaskEditor {...actions} editor={{task,date:task.scheduled}}/>);
 expect(html).toMatch(/<button class="primary" disabled=""/);
});
