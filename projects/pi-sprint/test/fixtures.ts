import type {ExtensionAPI} from '@earendil-works/pi-coding-agent';
import type {Task, WorkerResult} from '../types.ts';

export const model = {provider:'fixture', id:'model'};
export const task = (id:string, paths=[id], dependsOn:string[]=[]):Task => ({
  id, role:'builder', evidence:['inputs.md'], paths, dependsOn, status:'pending',
  assignment:`Write ${id}`, verify:`Read ${id}`
});
export const result = (id:string, status='returned'):WorkerResult => ({
  task:id, status, checkout:'/tmp/'+id, workerReport:'fixture', diagnostics:[], base:'base', role:'builder',
  contractPath:'.pi/skills/builder/SKILL.md', evidence:[], verificationRequested:'check',observed:{changed:[],outsideScope:[],head:'base'}
});

// Dynamic event registry used only by the fake Pi host; production uses the SDK overloads.
export function fakeHost(sendUserMessage=(text:string)=>{}) {
  type Handler = (...args:any[])=>any;
  const handlers:Record<string,Handler>={}, commands:Record<string,Handler>={};
  const pi = {
    on:(name:string,fn:Handler)=>{handlers[name]=fn;},
    registerCommand:(name:string,c:{handler:Handler})=>{commands[name]=c.handler;},
    sendUserMessage, sendMessage(){}
  } as unknown as ExtensionAPI;
  return {pi,handlers,commands};
}
