(function(current){
    var user = new GlideRecord('sys_user');
    if (gs.getProperty('glide.email.smtp.active','true') !== 'false' ||
        !user.get('user_name','itops.poc.test') ||
        user.getValue('email') !== 'itops@example.invalid') {
        current.setAbortAction(true);
        return;
    }
    current.recipient = user.getUniqueValue();
    current.phase = 'queued';
})(current);
