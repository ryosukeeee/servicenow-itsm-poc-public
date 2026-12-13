import '@servicenow/sdk/global'
import {Flow,trigger,action,wfa} from '@servicenow/sdk/automation'
import {health} from './health.now'

Flow({$id:Now.ID['dispatch'],name:'Dispatch test alarm',runAs:'system'},
wfa.trigger(trigger.record.created,{$id:Now.ID['created']},{table:'x_demo_itops_alarm'}),
params=>{
    const ticket = wfa.action(action.core.createRecord,{$id:Now.ID['ticket'],annotation:'テスト Incident 起票'},{
        table_name:'incident',
        values:`short_description=[ITOPS TEST] ${wfa.dataPill(params.trigger.current.sys_id,'string')}^caller_id=${wfa.dataPill(params.trigger.current.recipient,'reference')}^description=${wfa.dataPill(params.trigger.current.summary,'string')}`
    })
    // @ts-expect-error TS6133 Fluent requires named action instances.
    const link = wfa.action(action.core.updateRecord,{$id:Now.ID['start'],annotation:'Incident を記録'},{
        table_name:'x_demo_itops_alarm',record:wfa.dataPill(params.trigger.current,'reference'),
        values:`phase=checking^incident=${wfa.dataPill(ticket.record,'reference')}`
    })
    const check = wfa.action(health,{$id:Now.ID['check']},{
        event_id:wfa.dataPill(params.trigger.current.event_id,'string')
    })
    wfa.flowLogic.if({$id:Now.ID['branch_ok'],label:'正常',condition:`${wfa.dataPill(check.result,'string')}=ok`},()=>{
        // @ts-expect-error TS6133 Fluent requires named action instances.
        const note_ok = wfa.action(action.core.updateRecord,{$id:Now.ID['note_ok'], annotation:'Work notes · 正常'},{
            table_name:'incident',record:wfa.dataPill(ticket.record,'reference'),
            values:`work_notes=[ITOPS] 正常 (${wfa.dataPill(check.result,'string')})`
        })
        // @ts-expect-error TS6133 Fluent requires named action instances.
        const finish_ok = wfa.action(action.core.updateRecord,{$id:Now.ID['finish_ok'], annotation:'正常 · 通知を起動'},{
            table_name:'x_demo_itops_alarm',record:wfa.dataPill(params.trigger.current,'reference'),
            values:`phase=done^verdict=正常^reason=${wfa.dataPill(check.result,'string')}`
        })
    })
    wfa.flowLogic.elseIf({$id:Now.ID['branch_down'],label:'異常',condition:`${wfa.dataPill(check.result,'string')}=down`},()=>{
        // @ts-expect-error TS6133 Fluent requires named action instances.
        const note_down = wfa.action(action.core.updateRecord,{$id:Now.ID['note_down'], annotation:'Work notes · 異常'},{
            table_name:'incident',record:wfa.dataPill(ticket.record,'reference'),
            values:`work_notes=[ITOPS] 異常 (${wfa.dataPill(check.result,'string')})`
        })
        // @ts-expect-error TS6133 Fluent requires named action instances.
        const finish_down = wfa.action(action.core.updateRecord,{$id:Now.ID['finish_down'], annotation:'異常 · 通知を起動'},{
            table_name:'x_demo_itops_alarm',record:wfa.dataPill(params.trigger.current,'reference'),
            values:`phase=done^verdict=異常^reason=${wfa.dataPill(check.result,'string')}`
        })
    })
    wfa.flowLogic.else({$id:Now.ID['branch_other'],},()=>{
        // @ts-expect-error TS6133 Fluent requires named action instances.
        const note_other = wfa.action(action.core.updateRecord,{$id:Now.ID['note_other'], annotation:'Work notes · 判定不能'},{
            table_name:'incident',record:wfa.dataPill(ticket.record,'reference'),
            values:`work_notes=[ITOPS] 判定不能 (${wfa.dataPill(check.result,'string')})`
        })
        // @ts-expect-error TS6133 Fluent requires named action instances.
        const finish_other = wfa.action(action.core.updateRecord,{$id:Now.ID['finish_other'], annotation:'判定不能 · 通知を起動'},{
            table_name:'x_demo_itops_alarm',record:wfa.dataPill(params.trigger.current,'reference'),
            values:`phase=done^verdict=判定不能^reason=${wfa.dataPill(check.result,'string')}`
        })
    })
})
