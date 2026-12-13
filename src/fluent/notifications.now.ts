import '@servicenow/sdk/global'
import {EmailNotification} from '@servicenow/sdk/core'

// Keep the existing ID to replace the old catch-all notification.
EmailNotification({
    $id:Now.ID['notify'], name:'PoC service available', table:'x_demo_itops_alarm', active:true,
    triggerConditions:{generationType:'engine',onRecordUpdate:true,condition:'phaseCHANGESTOdone^verdict=正常^notify_toISNOTEMPTY'},
    recipientDetails:{recipientFields:['notify_to'],excludeDelegates:true,sendToCreator:true},
    emailContent:{
        contentType:'text/plain',omitWatermark:true,
        subject:'【PoCテスト】サービスは正常に動作しています（${incident.number}）',
        messageText:"サービスをご利用の皆さまへ\n\n監視アラームを受けて稼働状況を確認したところ、現在サービスは正常に動作しています。そのままご利用いただけます。\n\n引き続き問題が発生する場合は、発生時刻と操作内容を添えて、下記の受付番号をサポート窓口にお知らせください。\n\n受付番号：${incident.number}\nこのメールは検証用の自動通知です。実際のお問い合わせは不要です。"
    }
})
EmailNotification({
    $id:Now.ID['notify_down'], name:'PoC service disruption', table:'x_demo_itops_alarm', active:true,
    triggerConditions:{generationType:'engine',onRecordUpdate:true,condition:'phaseCHANGESTOdone^verdict=異常^notify_toISNOTEMPTY'},
    recipientDetails:{recipientFields:['notify_to'],excludeDelegates:true,sendToCreator:true},
    emailContent:{
        contentType:'text/plain',omitWatermark:true,
        subject:'【PoCテスト】サービスが正常に動作していません（${incident.number}）',
        messageText:"サービスをご利用の皆さまへ\n\n現在、サービスが正常に動作していないことを確認しました。一部の操作が完了しない可能性があります。ご不便をおかけし、申し訳ございません。\n\n時間をおいてから再度お試しください。登録や送信の途中でエラーが発生した場合は、二重登録を防ぐため、再操作の前に処理結果をご確認ください。\n\n受付番号：${incident.number}\nこのメールは検証用の自動通知です。実際の障害をお知らせするものではありません。"
    }
})
EmailNotification({
    $id:Now.ID['notify_developer'], name:'PoC investigation request', table:'x_demo_itops_alarm', active:true,
    triggerConditions:{generationType:'engine',onRecordUpdate:true,condition:'phaseCHANGESTOdone^verdict=判定不能^notify_toISNOTEMPTY'},
    recipientDetails:{recipientFields:['notify_to'],excludeDelegates:true,sendToCreator:true},
    emailContent:{
        contentType:'text/plain',omitWatermark:true,
        subject:'【PoCテスト】サービス稼働状況の詳細調査依頼（${incident.number}）',
        messageText:"開発チームの皆さまへ\n\n自動確認ではサービスの稼働状況を判定できませんでした。障害の有無と利用者への影響を調査してください。利用者への通知は保留しています。\n\nIncident：${incident.number}\n監視元：${source}\nイベントID：${event_id}\n判定理由：${reason}\n\n1. ServiceNow の外部通信ログで HTTP ステータスと応答時間を確認してください。\n2. 正常性確認 API のログとサービス本体の稼働状況を照合し、通信経路、応答形式、サービス本体のどこに問題があるかを切り分けてください。\n3. 調査結果、影響範囲、次の対応を Incident の Work notes に記録してください。\n\nこのメールは検証用です。実環境での作業は不要です。"
    }
})
