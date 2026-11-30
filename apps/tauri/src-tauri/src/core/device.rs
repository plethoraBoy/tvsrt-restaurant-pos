use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct DeviceInfo {
    pub os: &'static str,
    pub arch: &'static str,
    pub family: &'static str,
    pub app_version: &'static str,
    pub device_name: String,
}

pub fn info() -> DeviceInfo {
    DeviceInfo {
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
        family: std::env::consts::FAMILY,
        app_version: env!("CARGO_PKG_VERSION"),
        device_name: std::env::var("COMPUTERNAME")
            .or_else(|_| std::env::var("HOSTNAME"))
            .unwrap_or_else(|_| "unknown".into()),
    }
}
