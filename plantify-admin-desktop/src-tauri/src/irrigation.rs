// src-tauri/src/irrigation.rs
use rumqttc::{Client, Event, MqttOptions, Packet, QoS};
use std::{sync::Mutex, thread, time::Duration};
use tauri::{AppHandle, Emitter, Manager, State};

pub struct Mqtt(Mutex<Client>);

pub fn start(app: AppHandle) {
    let mut opts = MqttOptions::new("irrigation-desktop", "127.0.0.1", 1883);
    opts.set_keep_alive(Duration::from_secs(5));
    let (client, mut connection) = Client::new(opts, 10);
    app.manage(Mqtt(Mutex::new(client.clone())));

    thread::spawn(move || {
        for event in connection.iter() {
            match event {
                Ok(Event::Incoming(Packet::ConnAck(_))) => {
                    let _ = client.try_subscribe("irrigation/telemetry", QoS::AtMostOnce);
                }
                Ok(Event::Incoming(Packet::Publish(p))) => {
                    let text = String::from_utf8_lossy(&p.payload).to_string();
                    let _ = app.emit("irrigation:telemetry", text);
                }
                Err(_) => thread::sleep(Duration::from_secs(2)),
                _ => {}
            }
        }
    });
}

#[tauri::command]
pub fn irrigation_command(payload: String, mqtt: State<'_, Mqtt>) -> Result<(), String> {
    mqtt.0
        .lock()
        .map_err(|e| e.to_string())?
        .try_publish("irrigation/cmd", QoS::AtMostOnce, false, payload)
        .map_err(|e| e.to_string())
}
