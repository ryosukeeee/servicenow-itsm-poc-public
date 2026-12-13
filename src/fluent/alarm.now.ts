import '@servicenow/sdk/global'
import {Table,StringColumn,ReferenceColumn,RestApi,BusinessRule,Role} from '@servicenow/sdk/core'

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
        notify_to:ReferenceColumn({referenceTable:'sys_user'}),
        recipient:ReferenceColumn({referenceTable:'sys_user'})
    },
    index:[{name:'alarm_identity',unique:true,element:['source','event_id']}]
})
RestApi({
    $id:Now.ID['alarm_api'],name:'Test alarms',serviceId:'alarms',
    routes:[{$id:Now.ID['receive'],name:'Receive',method:'POST',path:'/v1/events',
        authentication:true,authorization:false,script:Now.include('../server/receive.js')}]
})
// Reuse the original rule ID so upgrades replace the old orchestration.
BusinessRule({$id:Now.ID['process'],name:'Validate test alarm recipient',table:'x_demo_itops_alarm',
    advanced:true,when:'before',action:['insert'],script:Now.include('../server/guard.js')})

BusinessRule({$id:Now.ID['route'],name:'Select PoC notification recipient',table:'x_demo_itops_alarm',
    advanced:true,when:'before',action:['update'],condition:"current.phase.changesTo('done')",
    script:Now.include('../server/route.js')})
