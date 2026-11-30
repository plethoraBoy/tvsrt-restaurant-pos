use serde::Serialize;
use std::io::Write;
use std::net::{TcpStream, ToSocketAddrs};
use std::time::Duration;

#[derive(Debug, Clone, Serialize)]
pub struct TransportResult {
    pub ok: bool,
    pub detail: String,
}

fn socket(host: &str, port: u16) -> Result<std::net::SocketAddr, String> {
    (host, port)
        .to_socket_addrs()
        .map_err(|e| format!("resolve {host}:{port}: {e}"))?
        .next()
        .ok_or_else(|| format!("no address for {host}:{port}"))
}

/// Real ESC/POS transport for LAN printers. USB and Bluetooth require an OS
/// driver or plugin and are deliberately not simulated here.
pub fn send_escpos(
    host: &str,
    port: u16,
    bytes: &[u8],
    timeout_ms: u64,
) -> Result<TransportResult, String> {
    let address = socket(host, port)?;
    let mut stream = TcpStream::connect_timeout(&address, Duration::from_millis(timeout_ms))
        .map_err(|e| format!("connect {host}:{port}: {e}"))?;
    stream
        .set_write_timeout(Some(Duration::from_millis(timeout_ms)))
        .map_err(|e| format!("write timeout: {e}"))?;
    stream.write_all(bytes).map_err(|e| format!("write: {e}"))?;
    stream.flush().map_err(|e| format!("flush: {e}"))?;
    Ok(TransportResult {
        ok: true,
        detail: format!("sent {} bytes to {host}:{port}", bytes.len()),
    })
}

pub fn probe(host: &str, port: u16, timeout_ms: u64) -> TransportResult {
    match socket(host, port).and_then(|address| {
        TcpStream::connect_timeout(&address, Duration::from_millis(timeout_ms))
            .map(|_| ())
            .map_err(|e| format!("connect {host}:{port}: {e}"))
    }) {
        Ok(()) => TransportResult {
            ok: true,
            detail: format!("{host}:{port} reachable"),
        },
        Err(error) => TransportResult {
            ok: false,
            detail: error,
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read;
    use std::net::TcpListener;

    #[test]
    fn sends_escaped_bytes_to_a_local_printer_stub() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let handle = std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut received = Vec::new();
            stream.read_to_end(&mut received).unwrap();
            received
        });
        let result = send_escpos("127.0.0.1", port, &[0x1b, 0x40, 0x41], 2000).unwrap();
        assert!(result.ok);
        assert_eq!(handle.join().unwrap(), vec![0x1b, 0x40, 0x41]);
    }

    #[test]
    fn probe_reports_unreachable_without_pretending_success() {
        let result = probe("127.0.0.1", 1, 200);
        assert!(!result.ok);
    }
}
