use keyring::Entry;

const SERVICE: &str = "com.restaurantpos.skyview";
const ACCESS: &str = "access_token";
const REFRESH: &str = "refresh_token";

/// Tokens live in the operating system credential store, never in SQLite,
/// localStorage, or a packaged configuration file.
pub struct Secrets;

impl Secrets {
    pub fn entry(account: &str) -> Result<Entry, String> {
        Entry::new(SERVICE, account).map_err(|e| format!("credential store unavailable: {e}"))
    }

    pub fn set_tokens(&self, access: &str, refresh: &str) -> Result<(), String> {
        Self::entry(ACCESS)?
            .set_password(access)
            .map_err(|e| format!("store access token: {e}"))?;
        Self::entry(REFRESH)?
            .set_password(refresh)
            .map_err(|e| format!("store refresh token: {e}"))?;
        Ok(())
    }

    pub fn access_token(&self) -> Option<String> {
        Self::entry(ACCESS).ok()?.get_password().ok()
    }

    pub fn refresh_token(&self) -> Option<String> {
        Self::entry(REFRESH).ok()?.get_password().ok()
    }

    pub fn has_tokens(&self) -> bool {
        self.access_token().is_some()
    }

    pub fn clear(&self) -> Result<(), String> {
        for account in [ACCESS, REFRESH] {
            let entry = Self::entry(account)?;
            let _ = entry.delete_credential();
        }
        Ok(())
    }
}
