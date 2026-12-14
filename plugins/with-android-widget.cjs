const { withAndroidManifest, withDangerousMod, withMainApplication } = require('expo/config-plugins');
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
  <ImageView android:id="@+id/lunea_ring" android:layout_width="match_parent" android:layout_height="match_parent"
    android:scaleType="fitCenter" android:src="@drawable/lunea_widget_ring"
    android:importantForAccessibility="no" />
  <TextView android:id="@+id/lunea_day" android:layout_width="wrap_content" android:layout_height="wrap_content"
    android:layout_gravity="center" android:text="@string/app_name" android:textStyle="bold"
    android:textColor="#B81246" android:background="@drawable/lunea_widget_center"
    android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:textSize="14sp"
    android:importantForAccessibility="no" />
</FrameLayout>`;

function provider(pkg) {
  return `package ${pkg};

import android.app.PendingIntent;
import android.app.AlarmManager;
import android.content.ComponentName;
import android.graphics.*;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.RemoteViews;

public final class LuneaWidget extends AppWidgetProvider {
  @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
    render(context, manager, ids, 0, 0);
  }

  @Override public void onReceive(Context context, Intent intent) {
    if ("${pkg}.WIDGET_EXPIRE".equals(intent.getAction())) sync(context, 0, 0, 0);
    else super.onReceive(context, intent);
  }

  // Keep no health data on disk or in alarm extras. Expiry only resets the shortcut.
  static synchronized void sync(Context context, int day, int total, long expiry) {
    AppWidgetManager manager = AppWidgetManager.getInstance(context);
    ComponentName component = new ComponentName(context, LuneaWidget.class);
    int[] ids = manager.getAppWidgetIds(component);
    PendingIntent reset = PendingIntent.getBroadcast(context, 0,
      new Intent("${pkg}.WIDGET_EXPIRE").setComponent(component), PendingIntent.FLAG_IMMUTABLE);
    AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
    long remaining = expiry - System.currentTimeMillis();
    if (day < 1 || day > 90 || remaining <= 0 || remaining > 26 * 3600000L || ids.length == 0) {
      if (ids.length > 0) render(context, manager, ids, 0, 0);
      alarms.cancel(reset);
      return;
    }
    alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, expiry, reset);
    render(context, manager, ids, day, total);
  }

  private static void render(Context context, AppWidgetManager manager, int[] ids, int day, int total) {
    Intent journal = new Intent(Intent.ACTION_VIEW, Uri.parse("lunea://journal"), context, MainActivity.class);
    PendingIntent open = PendingIntent.getActivity(context, 0, journal, PendingIntent.FLAG_IMMUTABLE);
    RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.lunea_widget);
    if (day > 0) {
      views.setTextViewText(R.id.lunea_day, "J" + day);
      views.setContentDescription(R.id.lunea_open, "Jour " + day + " du cycle. Ouvrir Lunea");
      if (total >= day && total <= 366) {
        Bitmap image = Bitmap.createBitmap(320, 320, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(image);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(28f);
        paint.setColor(0xFFEEDFE7);
        canvas.drawCircle(160f, 160f, 144f, paint);
        paint.setShader(new SweepGradient(160f, 160f, new int[] {
          0xFFDB2459, 0xFFFFBB7C, 0xFF54CEBC, 0xFFB196EB, 0xFFDB2459 }, null));
        paint.setStrokeCap(Paint.Cap.ROUND);
        canvas.rotate(-90f, 160f, 160f);
        canvas.drawArc(16f, 16f, 304f, 304f, 0f, 360f * day / total, false, paint);
        views.setImageViewBitmap(R.id.lunea_ring, image);
      }
    }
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
  config = withMainApplication(config, mod => {
    const marker = 'PackageList(this).packages.apply {';
    const call = 'add(LuneaWidgetPackage())';
    const source = mod.modResults.contents;
    if (!source.includes(marker)) throw new Error('Review MainApplication.kt widget registration');
    if (!source.includes(call)) mod.modResults.contents = source.replace(marker, marker + '\n          ' + call);
    return mod;
  });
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
      ['java/' + pkg.replaceAll('.', '/') + '/LuneaWidgetBridge.kt']:
        (await fs.readFile(path.join(__dirname, 'widget-android/LuneaWidgetBridge.kt'), 'utf8')).replace('app.lunea.mobile', pkg),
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
