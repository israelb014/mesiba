package com.ibfix.mesiba;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    static final String EXTRA_ROUTE = "mesiba_route";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(MesibaPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        if (savedInstanceState == null) takeRoute(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        takeRoute(intent);
    }

    /** מסך יעד שהגיע מהתראה או מווידג'ט. */
    private void takeRoute(Intent intent) {
        if (intent == null) return;
        String route = intent.getStringExtra(EXTRA_ROUTE);
        if (route == null || route.isEmpty()) return;
        intent.removeExtra(EXTRA_ROUTE);
        MesibaPlugin.deliverRoute(route);
    }
}
