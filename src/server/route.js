(function(current){
    current.setValue('notify_to', '');
    if (gs.getProperty('glide.email.smtp.active', 'true') !== 'false') return;
    var role = {'正常':'user', '異常':'user', '判定不能':'developer'}[current.getValue('verdict')];
    if (!role) return;
    var target = new GlideRecord('sys_user');
    if (target.get('user_name', 'itops.poc.' + role) &&
        target.getValue('active') === '1' && target.getValue('locked_out') === '1' &&
        target.getValue('email')) {
        current.setValue('notify_to', target.getUniqueValue());
    }
})(current);
