import { useEffect, useState } from "react";

import SmartFanPage from "./SmartFanPage";
import type { SensorData } from "./SmartFanPage";

const SERVER_URL = "http://192.168.0.211:5000";

function App() {
  const [isConnected, setIsConnected] = useState(false);

  const [sensorData, setSensorData] = useState<SensorData>({
    detected_count: 0,
    distance: 0.0,
    status: "주인을 찾는 중...",
    fan_speed: 0,
    osc_state: "OFF",
    user_detected: false,
    posture: "--",
    power_status: "OFF",
    is_manual_mode: false,
  });

  // Flask에서 센서 데이터 받기
  useEffect(() => {
    let isMounted = true;
    let timeoutId: number | undefined;

    const getData = async () => {
      try {
        const response = await fetch(`${SERVER_URL}/get_data`, {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error(
            `데이터 요청 실패: ${response.status}`,
          );
        }

        const data: SensorData = await response.json();

        if (!isMounted) {
          return;
        }

        console.log("서버에서 받은 데이터:", data);

        setSensorData(data);
        setIsConnected(true);
      } catch (error) {
        if (!isMounted) {
          return;
        }

        console.error("팀원 노트북 연결 실패:", error);
        setIsConnected(false);
      } finally {
        if (isMounted) {
          timeoutId = window.setTimeout(getData, 1000);
        }
      }
    };

    getData();

    return () => {
      isMounted = false;

      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
    };
  }, []);

  // 자동 모드 복귀 요청
  const handleAutoModeChange = async () => {
    const response = await fetch(
      `${SERVER_URL}/auto_mode`,
      {
        method: "POST",
      },
    );

    if (!response.ok) {
      throw new Error(
        `자동 모드 전환 실패: ${response.status}`,
      );
    }

    console.log("자동 모드 복귀 요청 전송 완료");
  };

  // 전원 ON/OFF를 Flask에 전송
  const handlePowerChange = async (
    isOn: boolean,
  ) => {
    const response = await fetch(
      `${SERVER_URL}/power`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          power: isOn,
        }),
      },
    );

    if (!response.ok) {
      throw new Error(
        `전원 제어 실패: ${response.status}`,
      );
    }

    console.log(
      "전원 정보 전송:",
      isOn ? "ON" : "OFF",
    );
  };

  // 1단, 2단, 3단을 Flask에 전송
  const handleFanLevelChange = async (
    level: 1 | 2 | 3,
  ) => {
    const response = await fetch(
      `${SERVER_URL}/fan_level`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          level,
        }),
      },
    );

    if (!response.ok) {
      throw new Error(
        `풍량 제어 실패: ${response.status}`,
      );
    }

    console.log("풍량 정보 전송:", level);
  };

  return (
    <SmartFanPage
      cameraStreamUrl={`${SERVER_URL}/video_feed`}
      isConnected={isConnected}
      sensorData={sensorData}
      onAutoModeChange={handleAutoModeChange}
      onPowerChange={handlePowerChange}
      onFanLevelChange={handleFanLevelChange}
    />
  );
}

export default App;