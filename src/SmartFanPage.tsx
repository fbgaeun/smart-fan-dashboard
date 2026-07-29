import React, {
  useEffect,
  useMemo,
  useState,
} from "react";

import "./SmartFanPage.css";

type FanLevel = 1 | 2 | 3;

type PostureState =
  | "UNKNOWN"
  | "SITTING"
  | "STANDING";

/*
 * 팀원 Python 서버의 current_data 구조와 동일한 타입
 */
export interface SensorData {
  detected_count: number;
  distance: number;
  status: string;
  fan_speed: number;
  osc_state: string;
  user_detected: boolean;
  posture: string;
  power_status: string;
  is_manual_mode: boolean;
}

interface SmartFanPageProps {
  /** D415 실시간 영상 주소 */
  cameraStreamUrl?: string;

  /** App.tsx에서 확인한 Flask 서버 연결 상태 */
  isConnected: boolean;

  /** App.tsx에서 /get_data로 받아온 데이터 */
  sensorData: SensorData;

  /** 자동 모드 복귀 요청 */
  onAutoModeChange?: () => Promise<void> | void;

  /** 전원 변경 요청 */
  onPowerChange?: (
    isOn: boolean,
  ) => Promise<void> | void;

  /** 풍량 변경 요청 */
  onFanLevelChange?: (
    level: FanLevel,
  ) => Promise<void> | void;
}

const SmartFanPage: React.FC<
  SmartFanPageProps
> = ({
  cameraStreamUrl,
  isConnected,
  sensorData,
  onAutoModeChange,
  onPowerChange,
  onFanLevelChange,
}) => {
  /*
   * 화면에서 사용하는 전원 상태
   */
  const [isPowerOn, setIsPowerOn] =
    useState(false);

    /*
 * 전원 변경 요청 후 서버 응답을 기다리는 상태
 */
const [pendingPower, setPendingPower] =
  useState<boolean | null>(null);

  /*
   * 화면에서 사용하는 풍량 상태
   */
  const [fanLevel, setFanLevel] =
    useState<FanLevel>(1);

  /*
   * 자동 모드 요청 중 중복 클릭 방지
   */
  const [
    isAutoModeLoading,
    setIsAutoModeLoading,
  ] = useState(false);

  /*
   * 팀원 서버의 user_detected 값을
   * 화면에서 사용하기 위한 상태
   */
  const [faceDetected, setFaceDetected] =
    useState(false);

  /*
   * 팀원 서버의 posture 값을
   * 프론트 내부 상태로 변환해서 저장
   */
  const [posture, setPosture] =
    useState<PostureState>("UNKNOWN");

  /*
   * 화면에 표시할 사용자 거리
   */
  const [
    distanceMeters,
    setDistanceMeters,
  ] = useState<number | null>(null);

  /*
 * 서버가 다시 연결될 때
 * 카메라 영상을 새로 요청하기 위한 값
 */
const [cameraReloadKey, setCameraReloadKey] =
  useState(0);

  /*
   * App.tsx에서 전달받은 sensorData가 바뀔 때마다
   * 화면 상태를 갱신합니다.
   */
  useEffect(() => {
    /*
     * 1. 사용자 감지 상태
     *
     * 팀원 서버:
     * user_detected: true 또는 false
     */
    setFaceDetected(
      Boolean(sensorData.user_detected),
    );

    /*
     * 2. 자세 상태
     *
     * 팀원 서버에서 실제로 보내는 값:
     * "앉음"
     * "서있음"
     * "--"
     */
    const postureValue = String(
      sensorData.posture ?? "--",
    ).trim();

    if (postureValue === "앉음") {
      setPosture("SITTING");
    } else if (
      postureValue === "서있음"
    ) {
      setPosture("STANDING");
    } else {
      setPosture("UNKNOWN");
    }

    /*
     * 3. 거리값
     *
     * 감지 상태에서는 0보다 큰 거리값이 들어옵니다.
     * 미감지 상태에서는 0.0이 들어올 수 있습니다.
     */
    const distance = Number(
      sensorData.distance,
    );

    if (
      Number.isFinite(distance) &&
      distance > 0
    ) {
      setDistanceMeters(distance);
    } else {
      setDistanceMeters(null);
    }

    /*
     * 4. 전원 상태
     *
     * 팀원 서버:
     * power_status: "ON" 또는 "OFF"
     */
    const serverPowerOn =
  String(
    sensorData.power_status,
  ).toUpperCase() === "ON";

/*
 * 전원 버튼을 누른 직후에는
 * 서버에서 들어오는 이전 상태를 잠시 무시합니다.
 *
 * 서버 상태가 요청한 상태와 같아지면
 * 서버 값을 다시 정상적으로 사용합니다.
 */
if (
  pendingPower === null ||
  serverPowerOn === pendingPower
) {
  setIsPowerOn(serverPowerOn);

  if (serverPowerOn === pendingPower) {
    setPendingPower(null);
  }
}

    /*
     * 5. 풍량 상태
     *
     * 팀원 서버:
     * fan_speed: 0, 1, 2 또는 3
     *
     * 0은 전원 OFF 상태이므로
     * 화면의 선택 단계는 변경하지 않습니다.
     */
    const serverFanLevel = Number(
      sensorData.fan_speed,
    );

    if (
      serverFanLevel === 1 ||
      serverFanLevel === 2 ||
      serverFanLevel === 3
    ) {
      setFanLevel(
        serverFanLevel as FanLevel,
      );
    }
  }, [sensorData, pendingPower]);

  /*
   * 서버 연결이 끊기면 화면 상태를
   * 안전한 초기 상태로 변경합니다.
   */
  /*
 * 서버 연결 상태가 바뀔 때 실행
 */
useEffect(() => {
  if (!isConnected) {
    /*
     * 서버 연결이 끊기면 화면 상태 초기화
     */
    setIsPowerOn(false);
    setPendingPower(null);
    setFanLevel(1);
    setFaceDetected(false);
    setPosture("UNKNOWN");
    setDistanceMeters(null);

    return;
  }

  /*
   * 서버가 다시 연결되면
   * 카메라 img를 새로 만들어 영상 재접속
   */
  setCameraReloadKey(
    (previousKey) => previousKey + 1,
  );
}, [isConnected]);

  /*
   * 카메라 아래쪽 상태 문구와
   * 전원 패널 설명 문구를 결정합니다.
   */
  const currentStatus = useMemo(() => {
    /*
     * 서버와 연결되지 않은 상태
     */
    if (!isConnected) {
      return {
        text: "시스템 미연결",
        description:
          "팀원 노트북 서버 연결을 확인해주세요.",
        className: "idle",
      };
    }

    /*
     * 전원이 꺼진 상태
     */
    if (!isPowerOn) {
      return {
        text: "전원 꺼짐",
        description:
          "전원 버튼을 눌러 시작하세요.",
        className: "power-off",
      };
    }

    /*
     * 아직 사용자를 감지하지 못한 상태
     */
    if (!faceDetected) {
      return {
        text:
          sensorData.status ||
          "얼굴 탐색 중",
        description:
          "사용자의 얼굴을 기다리고 있습니다.",
        className: "idle",
      };
    }

    /*
     * 사용자 감지는 됐지만 자세값이
     * 아직 정확하게 들어오지 않은 상태
     */
    return {
      text:
        sensorData.status ||
        "사용자 인식",
      description:
        "사용자를 인식하여 추적하고 있습니다.",
      className: "detected",
    };
  }, [
    isConnected,
    isPowerOn,
    faceDetected,
    posture,
    sensorData.status,
  ]);

  /*
   * 자동 모드 버튼 클릭
   */
  const handleAutoModeClick = async () => {
    if (
      !isConnected ||
      isAutoModeLoading ||
      !sensorData.is_manual_mode
    ) {
      return;
    }

    try {
      setIsAutoModeLoading(true);

      /*
       * App.tsx의 /auto_mode 요청 실행
       */
      await onAutoModeChange?.();
    } catch (error) {
      console.error(
        "자동 모드 전환 실패:",
        error,
      );
    } finally {
      setIsAutoModeLoading(false);
    }
  };

  /*
   * 전원 버튼 클릭
   */
  const handlePowerClick = async () => {
  const previousPower = isPowerOn;
  const previousLevel = fanLevel;
  const nextPower = !isPowerOn;

  /*
   * 서버가 이전 값을 보내더라도
   * 버튼이 즉시 원상복구되지 않도록 저장
   */
  setPendingPower(nextPower);

  /*
   * 화면을 먼저 변경
   */
  if (nextPower) {
    setIsPowerOn(true);
    setFanLevel(1);
  } else {
    setIsPowerOn(false);
  }

  try {
    /*
     * App.tsx에서 전원 요청 함수가
     * 전달되지 않았다면 오류 처리
     */
    if (!onPowerChange) {
      throw new Error(
        "onPowerChange 함수가 연결되지 않았습니다.",
      );
    }

    /*
     * App.tsx의 전원 변경 요청 실행
     */
    await onPowerChange(nextPower);

    /*
     * 전원을 켰을 때만 풍량을 1단으로 설정
     */
    if (nextPower) {
      await onFanLevelChange?.(1);
    }
  } catch (error) {
    console.error(
      "전원 변경 실패:",
      error,
    );

    /*
     * 요청에 실패하면 이전 상태로 복구
     */
    setPendingPower(null);
    setIsPowerOn(previousPower);
    setFanLevel(previousLevel);
  }
};

  /*
   * 풍량 버튼 클릭
   */
  const handleFanLevelClick = async (
    level: FanLevel,
  ) => {
    /*
     * 전원이 꺼져 있으면 풍량 변경 불가능
     */
    if (!isPowerOn) {
      return;
    }

    const previousLevel = fanLevel;

    /*
     * 버튼 선택 상태를 먼저 변경
     */
    setFanLevel(level);

    try {
      /*
       * App.tsx의 /fan_level 요청 실행
       */
      await onFanLevelChange?.(level);
    } catch (error) {
      console.error(
        "풍량 변경 실패:",
        error,
      );

      /*
       * 요청 실패 시 이전 풍량으로 복구
       */
      setFanLevel(previousLevel);
    }
  };

  return (
    <main className="smart-fan-page">
      {/* 상단 제목 및 연결 상태 */}
      <header className="top-header">
        <div className="brand">
          

          <div>
            <h1>
              스마트 개인 맞춤 선풍기
            </h1>

            <p>
              사람을 인식하여 자동으로
              따라가는 똑똑한 선풍기
            </p>
          </div>
        </div>

        {/* Flask /get_data 통신 결과 */}
        <div
          className={`connection-badge ${
            isConnected
              ? "connected"
              : "disconnected"
          }`}
        >
          <span className="status-dot" />

          {isConnected
            ? "시스템 연결"
            : "시스템 미연결"}
        </div>
      </header>

      <section className="main-layout">
  <div className="left-column">

    {/* 카메라 화면 */}
    <article className="camera-card">
          <div className="camera-toolbar">
            

            {/* 팀원 서버의 user_detected 사용 */}
            <span
  className={`detect-badge ${
    isConnected &&
    isPowerOn &&
    faceDetected
      ? "active"
      : ""
  }`}
>
  {!isConnected
    ? "시스템 미연결"
    : !isPowerOn
    ? "전원 꺼짐"
    : faceDetected
    ? "사용자 추적 중"
    : "얼굴 인식 대기"}
</span>
          </div>

          <div className="camera-view">
  {cameraStreamUrl && isConnected ? (
    <img
      key={cameraReloadKey}
      src={`${cameraStreamUrl}?reload=${cameraReloadKey}`}
      alt="D415 실시간 카메라 영상"
      className="camera-stream"
    />
  ) : (
    <div className="camera-placeholder">
      <div className="camera-placeholder-icon">
        📷
      </div>

      <strong>
        {isConnected
          ? "D415 영상 연결 중"
          : "서버 연결 대기 중"}
      </strong>

      <span>
        {isConnected
          ? "카메라 영상을 불러오고 있습니다."
          : "서버가 연결되면 영상이 표시됩니다."}
      </span>
    </div>
  )}

            {/* 거리값이 0보다 클 때만 표시 */}
            {isConnected &&
              isPowerOn &&
              distanceMeters !== null && (
              <div className="camera-distance">
                <span>거리</span>

                <strong>
                  {distanceMeters.toFixed(
                    1,
                  )}
                  m
                </strong>
              </div>
            )}

            
          </div>
        </article>

<section className="status-strip">
  <StatusItem
  icon={
    <svg
      viewBox="0 0 100 100"
      className="status-svg-icon"
    >
      <circle
        cx="50"
        cy="32"
        r="16"
      />

      <path
        d="M22 82 C25 58, 38 50, 50 50 C62 50, 75 58, 78 82"
      />
    </svg>
  }
  label="사용자 감지"
  value={
  !isConnected
    ? "미감지"
    : !isPowerOn
    ? "미감지"
    : sensorData.user_detected
    ? "감지"
    : "미감지"
}
/>
</section>

</div>

{/* 오른쪽 전원 및 풍량 패널 */}
<aside className="control-column">
          <section className="panel power-panel">
            <h2>전원</h2>

            <div className="power-content">
              <button
  type="button"
  className={`power-button ${
    isPowerOn
      ? "on"
      : "off"
  }`}
  onClick={handlePowerClick}
  aria-pressed={isPowerOn}
  aria-label={
    isPowerOn
      ? "선풍기 전원 끄기"
      : "선풍기 전원 켜기"
  }
>
  <svg
    className="power-icon"
    viewBox="0 0 100 100"
    aria-hidden="true"
  >
    <line
      x1="50"
      y1="14"
      x2="50"
      y2="46"
    />

    <path
      d="
        M 30 29
        A 31 31 0 1 0 70 29
      "
    />
  </svg>
</button>

              <div className="power-info">
                <span>전원 상태</span>

                <strong
                  className={
                    isPowerOn
                      ? "on-text"
                      : "off-text"
                  }
                >
                  {isPowerOn
                    ? "ON"
                    : "OFF"}
                </strong>

                <p>
                  {isPowerOn
                    ? currentStatus.description
                    : "전원 버튼을 눌러 시작하세요."}
                </p>
              </div>
            </div>
          </section>

          <section className="panel fan-level-panel">
            <h2>풍량 설정</h2>

            <div className="mode-control-row">
              <div className="mode-status">
                <span>현재 모드</span>

                <strong
                  className={
                    sensorData.is_manual_mode
                      ? "manual"
                      : "auto"
                  }
                >
                  {sensorData.is_manual_mode
                    ? "수동 모드"
                    : "자동 모드"}
                </strong>
              </div>

              <button
                type="button"
                className="auto-mode-button"
                onClick={handleAutoModeClick}
                disabled={
                  !isConnected ||
                  isAutoModeLoading ||
                  !sensorData.is_manual_mode
                }
              >
                {isAutoModeLoading
                  ? "전환 중..."
                  : sensorData.is_manual_mode
                    ? "자동 모드로 복귀"
                    : "자동 모드 작동 중"}
              </button>
            </div>

            <div className="fan-level-grid">
              {(
                [1, 2, 3] as FanLevel[]
              ).map((level) => (
                <button
                  key={level}
                  type="button"
                  className={`fan-level-button ${
                    fanLevel === level &&
                    isPowerOn
                      ? "selected"
                      : ""
                  }`}
                  onClick={() =>
                    handleFanLevelClick(
                      level,
                    )
                  }
                  disabled={!isPowerOn}
                >
                  <span
  className="fan-icon"
  aria-hidden="true"
>
  {Array.from({
    length: level,
  }).map((_, index) => (
    <svg
      key={index}
      viewBox="0 0 100 100"
      className="fan-svg-icon"
    >
      <circle
        cx="50"
        cy="50"
        r="8"
      />

      <path
        d="M50 42 C42 20, 58 12, 66 28 C70 38, 60 44, 50 42"
      />

      <path
        d="M57 52 C79 44, 88 60, 72 69 C62 74, 55 64, 57 52"
      />

      <path
        d="M43 55 C30 75, 12 66, 22 49 C28 39, 39 44, 43 55"
      />
    </svg>
  ))}
</span>

                  <strong>
                    {level}단
                  </strong>
                </button>
              ))}
            </div>
          </section>
        </aside>
      </section>

      
    </main>
  );
};

interface StatusItemProps {
  icon: React.ReactNode;
  label: string;
  value: string;
}

const StatusItem: React.FC<
  StatusItemProps
> = ({
  icon,
  label,
  value,
}) => {
  return (
    <div className="status-item">
      <span
        className="status-item-icon"
        aria-hidden="true"
      >
        {icon}
      </span>

      <div>
        <span>{label}</span>

        <strong>{value}</strong>
      </div>
    </div>
  );
};

export default SmartFanPage;