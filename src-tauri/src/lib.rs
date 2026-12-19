use tauri::{TitleBarStyle, WebviewUrl, WebviewWindowBuilder};

/// The desktop app is a shell around the Next.js app (design.md 9.3, option A).
/// Sign-in, database access and cron stay on the server. The window opens on a small
/// local "Starting Orqestra" page, which waits for the server and then moves to the URL
/// from ORQESTRA_URL (default: the local dev server). If the server is not running, the
/// page says so instead of leaving a blank window.
const DEFAULT_URL: &str = "http://localhost:3000";

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let raw = std::env::var("ORQESTRA_URL").unwrap_or_else(|_| DEFAULT_URL.to_string());
            let url: tauri::Url = raw.parse().map_err(|e| format!("ORQESTRA_URL is not a valid URL: {e}"))?;
            let target = url.as_str().replace('\\', "").replace('"', "%22");
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Orqestra")
                .initialization_script(format!(
                    "window.__ORQESTRA_URL__ = \"{target}\"; document.addEventListener('DOMContentLoaded', () => document.documentElement.setAttribute('data-desktop', 'macos'));"
                ))
                // A transparent webview lets the macOS vibrancy layer show through the app.
                .transparent(true)
                // macOS: the title bar is transparent and the traffic lights sit over the
                // app, so the window reads as one surface. The app draws a drag strip at the top.
                .title_bar_style(TitleBarStyle::Overlay)
                .hidden_title(true)
                .inner_size(1200.0, 800.0)
                .min_inner_size(960.0, 640.0)
                .on_page_load(|_, payload| println!("page {:?}: {}", payload.event(), payload.url()))
                .build()?;
            // Frosted, wallpaper-tinted glass behind the app, like native macOS sidebars.
            #[cfg(target_os = "macos")]
            {
                use window_vibrancy::{apply_vibrancy, NSVisualEffectMaterial, NSVisualEffectState};
                apply_vibrancy(&window, NSVisualEffectMaterial::UnderWindowBackground, Some(NSVisualEffectState::Active), None)
                    .map_err(|e| format!("could not apply window vibrancy: {e}"))?;
            }
            // `tauri dev` runs a bare binary, so macOS shows a generic dock icon. Set ours explicitly.
            #[cfg(target_os = "macos")]
            set_dock_icon();
            window.set_focus()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Orqestra");
}

#[cfg(target_os = "macos")]
fn set_dock_icon() {
    use objc2::{AnyThread, MainThreadMarker};
    use objc2_app_kit::{NSApplication, NSImage};
    use objc2_foundation::NSData;

    static ICON: &[u8] = include_bytes!("../icons/icon.png");
    let Some(mtm) = MainThreadMarker::new() else { return };
    let data = NSData::with_bytes(ICON);
    if let Some(image) = NSImage::initWithData(NSImage::alloc(), &data) {
        unsafe { NSApplication::sharedApplication(mtm).setApplicationIconImage(Some(&image)) };
    }
}
