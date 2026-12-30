package id.newtonbc.bridge;
import android.app.Notification;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.os.Bundle;

public final class MerchantListener extends NotificationListenerService {
    @Override public void onNotificationPosted(StatusBarNotification sbn) {
        // Filter source before obtaining any notification content. No inbox/history scan.
        if(sbn==null||!MerchantParser.PACKAGE.equals(sbn.getPackageName())||!BridgeStore.isPaired(this))return;
        Notification n=sbn.getNotification();
        if(n==null||(n.flags&Notification.FLAG_GROUP_SUMMARY)!=0)return;
        Bundle extras=n.extras;if(extras==null)return;
        Integer amount=MerchantParser.parse(sbn.getPackageName(),extras.getCharSequence(Notification.EXTRA_TITLE),extras.getCharSequence(Notification.EXTRA_TEXT));
        if(amount==null)return;
        long at=sbn.getPostTime();
        BridgeStore.capture(this,MerchantParser.eventKey(sbn.getKey(),at,amount),amount,at);
    }
}
