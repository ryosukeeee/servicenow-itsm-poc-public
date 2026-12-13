import '@servicenow/sdk/global'
import {Table,StringColumn,ReferenceColumn,RestApi,BusinessRule,EmailNotification,Role} from '@servicenow/sdk/core'
import {Flow,trigger,action,wfa} from '@servicenow/sdk/automation'

export const ingest = Role({name:'x_demo_itops.ingest'})
export const x_demo_itops_alarm = Table({
    name:'x_demo_itops_alarm', label:'PoC Alarm', createAccessControls:true,
    schema:{
        source:StringColumn({mandatory:true,maxLength:64}),
        event_id:StringColumn({mandatory:true,maxLength:64}),
        summary:StringColumn({mandatory:true,maxLength:160}),
        phase:StringColumn({maxLength:32}),
        incident:ReferenceColumn({referenceTable:'incident'}),
        verdict:StringColumn({maxLength:32}),
        reason:StringColumn({maxLength:80}),
        recipient:ReferenceColumn({referenceTable:'sys_user'})
    },
    index:[{name:'alarm_identity',unique:true,element:['source','event_id']}]
})
RestApi({
    $id:Now.ID['alarm_api'],name:'Test alarms',serviceId:'alarms',
    routes:[{$id:Now.ID['receive'],name:'Receive',method:'POST',path:'/v1/events',
        authentication:true,authorization:false,script:Now.include('../server/receive.js')}]
})
Flow({$id:Now.ID['dispatch'],name:'Dispatch test alarm',runAs:'system'},
    wfa.trigger(trigger.record.created,{$id:Now.ID['created']},{table:'x_demo_itops_alarm'}),
    params=>{
        // @ts-expect-error TS6133 Fluent requires a binding for the final action.
        const _start = wfa.action(action.core.updateRecord,{$id:Now.ID['start']},{
            table_name:'x_demo_itops_alarm',record:wfa.dataPill(params.trigger.current,'reference'),values:'phase=ready'
        })
    })
BusinessRule({$id:Now.ID['process'],name:'Process queued test alarm',table:'x_demo_itops_alarm',
    advanced:true,when:'before',action:['update'],condition:"current.phase.changesTo('ready') && previous.phase == 'queued' && current.incident.nil()",
    script:Now.include('../server/process.js')})
EmailNotification({$id:Now.ID['notify'],name:'PoC health result',table:'x_demo_itops_alarm',active:true,
    triggerConditions:{generationType:'engine',onRecordUpdate:true,condition:'phaseCHANGESTOdone^recipientISNOTEMPTY'},
    recipientDetails:{recipientFields:['recipient'],excludeDelegates:true,sendToCreator:true},
    emailContent:{contentType:'text/plain',subject:'[ITOPS] ${verdict} ${event_id}',messageText:'Incident ${incident} — ${verdict} (${reason})'}})
