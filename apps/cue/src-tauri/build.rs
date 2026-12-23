include!("../../../crates/projection/src/commands.in");

fn main() {
    let plugin = tauri_build::InlinedPlugin::new()
        .commands(COMMANDS)
        .default_permission(tauri_build::DefaultPermissionRule::AllowAllCommands);
    tauri_build::try_build(tauri_build::Attributes::new().plugin("projection", plugin))
        .expect("cannot run tauri-build");
}
