import '@servicenow/sdk/global'
import {StringColumn} from '@servicenow/sdk/core'
import {Action,actionStep,wfa} from '@servicenow/sdk/automation'

export const health = Action({
    $id:Now.ID['health'],name:'Check test service health',access:'package_private',
    inputs:{event_id:StringColumn({label:'Event ID',mandatory:true})},
    outputs:{result:StringColumn({label:'Result'})}
}, params=>{
    const probe = wfa.actionStep(actionStep.script,{$id:Now.ID['probe'],label:'GET test health'},{
        required_run_time:'instance',script:Now.include('../server/health-check.js'),
        inputVariables:{event_id:{label:'Event ID',value:wfa.dataPill(params.inputs.event_id,'string')}},
        outputVariables:{result:StringColumn({label:'Result'})}
    })
    wfa.assignActionOutputs(params.outputs,{result:wfa.dataPill(probe.result,'string')})
})
