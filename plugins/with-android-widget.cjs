const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');
const fs = require('node:fs/promises');
const path = require('node:path');

const info = `<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
  android:minWidth="110dp" android:minHeight="110dp"
  android:targetCellWidth="2" android:targetCellHeight="2"
  android:updatePeriodMillis="0" android:widgetCategory="home_screen"
  android:initialLayout="@layout/lunea_widget" android:previewLayout="@layout/lunea_widget"
  android:previewImage="@drawable/lunea_widget_ring" />`;

const layout = `<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:id="@+id/lunea_open" android:layout_width="match_parent" android:layout_height="match_parent"
  android:contentDescription="@string/lunea_widget_open" android:padding="4dp">
  <ImageView android:layout_width="match_parent" android:layout_height="match_parent"
    android:scaleType="fitCenter" android:src="@drawable/lunea_widget_ring"
    android:importantForAccessibility="no" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content"
    android:layout_gravity="center" android:text="@string/app_name" android:textStyle="bold"
    android:textColor="#B81246" android:background="@drawable/lunea_widget_center"
    android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:textSize="14sp"
    android:importantForAccessibility="no" />
</FrameLayout>`;

function provider(pkg) {
  return `package ${pkg};

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.RemoteViews;

public final class LuneaWidget extends AppWidgetProvider {
  @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
    Intent journal = new Intent(Intent.ACTION_VIEW, Uri.parse("lunea://journal"), context, MainActivity.class);
    PendingIntent open = PendingIntent.getActivity(context, 0, journal, PendingIntent.FLAG_IMMUTABLE);
    RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.lunea_widget);
    views.setOnClickPendingIntent(R.id.lunea_open, open);
    manager.updateAppWidget(ids, views);
  }
}
`;
}

module.exports = function withAndroidWidget(config) {
  const pkg = config.android?.package;
  if (!pkg || !/^[a-zA-Z_]\w*(\.[a-zA-Z_]\w*)+$/.test(pkg)) throw new Error('Invalid Android package');
  const name = pkg + '.LuneaWidget';
  config = withAndroidManifest(config, mod => {
    const app = mod.modResults.manifest.application[0];
    app.receiver = (app.receiver ?? []).filter(item => item.$['android:name'] !== name);
    app.receiver.push({
      $: { 'android:name': name, 'android:exported': 'false', 'android:label': '@string/app_name' },
      'intent-filter': [{ action: [{ $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } }] }],
      'meta-data': [{ $: { 'android:name': 'android.appwidget.provider', 'android:resource': '@xml/lunea_widget' } }],
    });
    return mod;
  });
  return withDangerousMod(config, ['android', async mod => {
    const main = path.join(mod.modRequest.platformProjectRoot, 'app/src/main');
    const files = {
      ['java/' + pkg.replaceAll('.', '/') + '/LuneaWidget.java']: provider(pkg),
      'res/xml/lunea_widget.xml': info,
      'res/layout/lunea_widget.xml': layout,
      'res/values/lunea_widget.xml': '<resources><string name="lunea_widget_open">Ouvrir Lunea</string></resources>',
      'res/drawable/lunea_widget_center.xml': '<shape xmlns:android="http://schemas.android.com/apk/res/android"><solid android:color="#FFFAFB"/><corners android:radius="20dp"/></shape>',
    };
    for (const [file, contents] of Object.entries(files)) {
      const target = path.join(main, file);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, contents);
    }
    const drawable = path.join(main, 'res/drawable-nodpi');
    await fs.mkdir(drawable, { recursive: true });
    await fs.copyFile(path.join(mod.modRequest.projectRoot, 'assets/cycle.png'), path.join(drawable, 'lunea_widget_ring.png'));
    return mod;
  }]);
};
