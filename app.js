// 편광현미경 가상 실험실 - Core Script

// 1. 애플리케이션 상태 변수
let state = {
    nicolMode: 'PPL',       // 'PPL' (개방) 또는 'XPL' (직교)
    currentMineral: 'biotite', // 'garnet', 'biotite', 'quartz'
    rotationAngle: 0,       // 재물대 회전 각도 (0 ~ 360도)
    thickness: 30,          // 박편 두께 d (1 ~ 50 um)
    birefringence: 0.009,   // 복굴절률 Δn (0.001 ~ 0.060)
    retardation: 270,       // 지연값 R (nm) = d * Δn * 1000
    activeTab: 'schematic',  // 우측 활성 탭: 'schematic', 'chart', 'theory'
    isDragging: false,      // 뷰파인더 드래그 회전 여부
    lastMouseAngle: 0
};

// 2. DOM 요소 참조
let canvas, ctx;
let chartCanvas, chartCtx;
let angleSlider, thicknessSlider, birefringenceSlider;
let angleValueDisplay, thicknessValue, birefringenceValue;
let currentAngleText, modeBadge, btnPPL, btnXPL;
let infoRetardation, infoOrder, infoStatus, chartPointer;
let waveStatusTitle, waveStatusDesc;
let schematicAnalyzer, schematicMineralDesc, analyzerDesc;

// 3. 미셸-레비 차트용 색상 스펙트럼 구간 정의 (Retardation -> RGB)
const mlColorPoints = [
    { r: 0, rgb: { r: 0, g: 0, b: 0 } },
    { r: 50, rgb: { r: 40, g: 40, b: 40 } },
    { r: 100, rgb: { r: 80, g: 80, b: 80 } },
    { r: 150, rgb: { r: 130, g: 130, b: 130 } },
    { r: 200, rgb: { r: 190, g: 190, b: 190 } },
    { r: 240, rgb: { r: 235, g: 220, b: 180 } }, // 1차 백황색
    { r: 270, rgb: { r: 250, g: 215, b: 120 } }, // 1차 황색 (석영 표준)
    { r: 350, rgb: { r: 255, g: 165, b: 40 } },  // 1차 오렌지
    { r: 450, rgb: { r: 255, g: 80, b: 60 } },   // 1차 적색
    { r: 550, rgb: { r: 180, g: 60, b: 170 } },  // 1차 민감색 (붉은보라색)
    { r: 600, rgb: { r: 60, g: 80, b: 230 } },   // 2차 청색
    { r: 680, rgb: { r: 40, g: 170, b: 140 } },  // 2차 녹색
    { r: 750, rgb: { r: 180, g: 210, b: 70 } },  // 2차 연두색
    { r: 820, rgb: { r: 245, g: 200, b: 80 } },  // 2차 황색
    { r: 900, rgb: { r: 250, g: 120, b: 120 } }, // 2차 적자색 (핑크)
    { r: 1000, rgb: { r: 190, g: 70, b: 190 } }, // 2차 보라색
    { r: 1100, rgb: { r: 60, g: 140, b: 190 } }, // 3차 녹청색
    { r: 1200, rgb: { r: 80, g: 185, b: 100 } }, // 3차 백록색
    { r: 1350, rgb: { r: 180, g: 180, b: 90 } }, // 3차 담황색
    { r: 1450, rgb: { r: 210, g: 120, b: 120 } }, // 3차 담홍색
    { r: 1600, rgb: { r: 180, g: 180, b: 180 } }  // 고차 백색
];

// 지연값(R)에 따른 간섭색 RGB 계산 함수 (선형 보간)
function getInterferenceColor(rValue) {
    // 경계값 처리
    if (rValue <= 0) return { r: 0, g: 0, b: 0 };
    if (rValue >= 1600) return { r: 200, g: 200, b: 200 };

    // 구간 찾기
    for (let i = 0; i < mlColorPoints.length - 1; i++) {
        let p1 = mlColorPoints[i];
        let p2 = mlColorPoints[i + 1];
        if (rValue >= p1.r && rValue <= p2.r) {
            let t = (rValue - p1.r) / (p2.r - p1.r);
            return {
                r: Math.round(p1.rgb.r + t * (p2.rgb.r - p1.rgb.r)),
                g: Math.round(p1.rgb.g + t * (p2.rgb.g - p1.rgb.g)),
                b: Math.round(p1.rgb.b + t * (p2.rgb.b - p1.rgb.b))
            };
        }
    }
    return { r: 255, g: 255, b: 255 };
}

// 4. 초기화 함수
window.addEventListener('DOMContentLoaded', () => {
    initDOM();
    initEvents();
    initCanvasDrag();
    
    // 미셸-레비 차트 배경 렌더링
    drawMichelLevyBackground();
    
    // 계산 업데이트 및 최초 루프 작동
    updateCalculations();
    animate();
});

function initDOM() {
    canvas = document.getElementById('microscopeCanvas');
    ctx = canvas.getContext('2d');
    chartCanvas = document.getElementById('michelLevyCanvas');
    chartCtx = chartCanvas.getContext('2d');

    angleSlider = document.getElementById('angleSlider');
    thicknessSlider = document.getElementById('thicknessSlider');
    birefringenceSlider = document.getElementById('birefringenceSlider');

    angleValueDisplay = document.getElementById('angleValueDisplay');
    thicknessValue = document.getElementById('thicknessValue');
    birefringenceValue = document.getElementById('birefringenceValue');
    
    currentAngleText = document.getElementById('currentAngleText');
    modeBadge = document.getElementById('modeBadge');
    btnPPL = document.getElementById('btnPPL');
    btnXPL = document.getElementById('btnXPL');

    infoRetardation = document.getElementById('infoRetardation');
    infoOrder = document.getElementById('infoOrder');
    infoStatus = document.getElementById('infoStatus');
    chartPointer = document.getElementById('chartPointer');

    waveStatusTitle = document.getElementById('waveStatusTitle');
    waveStatusDesc = document.getElementById('waveStatusDesc');

    schematicAnalyzer = document.getElementById('schematicAnalyzer');
    schematicMineralDesc = document.getElementById('schematicMineralDesc');
    analyzerDesc = document.getElementById('analyzerDesc');
}

function initEvents() {
    // 슬라이더 조작 이벤트 연결
    angleSlider.addEventListener('input', (e) => {
        state.rotationAngle = parseInt(e.target.value);
        updateCalculations();
    });

    thicknessSlider.addEventListener('input', (e) => {
        state.thickness = parseFloat(e.target.value);
        updateCalculations();
    });

    birefringenceSlider.addEventListener('input', (e) => {
        state.birefringence = parseFloat(e.target.value);
        updateCalculations();
    });
}

// 뷰파인더 캔버스 마우스/터치 드래그로 광물 회전시키기
function initCanvasDrag() {
    const getMousePosAngle = (evt) => {
        let rect = canvas.getBoundingClientRect();
        let clientX = evt.touches ? evt.touches[0].clientX : evt.clientX;
        let clientY = evt.touches ? evt.touches[0].clientY : evt.clientY;
        let x = clientX - rect.left - canvas.width / 2;
        let y = clientY - rect.top - canvas.height / 2;
        return Math.atan2(y, x);
    };

    const startDrag = (evt) => {
        state.isDragging = true;
        state.lastMouseAngle = getMousePosAngle(evt);
        if (evt.cancelable) evt.preventDefault();
    };

    const doDrag = (evt) => {
        if (!state.isDragging) return;
        let currentAngle = getMousePosAngle(evt);
        let angleDiff = currentAngle - state.lastMouseAngle;
        
        // 디그리 단위 변환 후 가산
        let degDiff = Math.round(angleDiff * (180 / Math.PI));
        state.rotationAngle = (state.rotationAngle + degDiff + 360) % 360;
        
        state.lastMouseAngle = currentAngle;
        angleSlider.value = state.rotationAngle;
        updateCalculations();
    };

    const stopDrag = () => {
        state.isDragging = false;
    };

    // 마우스 이벤트
    canvas.addEventListener('mousedown', startDrag);
    window.addEventListener('mousemove', doDrag);
    window.addEventListener('mouseup', stopDrag);

    // 터치 이벤트
    canvas.addEventListener('touchstart', startDrag, { passive: false });
    window.addEventListener('touchmove', doDrag, { passive: false });
    window.addEventListener('touchend', stopDrag);
}

// 5. 니콜 모드 제어 (PPL / XPL)
function setNicolMode(mode) {
    state.nicolMode = mode;
    
    // UI 클래스 업데이트
    if (mode === 'PPL') {
        btnPPL.classList.add('active', 'ppl-active');
        btnXPL.classList.remove('active', 'xpl-active');
        modeBadge.innerText = "개방 니콜 (PPL)";
        modeBadge.className = "mode-badge ppl";
    } else {
        btnXPL.classList.add('active', 'xpl-active');
        btnPPL.classList.remove('active', 'ppl-active');
        modeBadge.innerText = "직교 니콜 (XPL)";
        modeBadge.className = "mode-badge xpl";
    }
    
    updateWaveStatusText();
    updateCalculations();
    updateSchematicUI();
}

// 6. 광물 선택
function selectMineral(mineralName) {
    state.currentMineral = mineralName;
    
    // 버튼 active 토글
    document.getElementById('minGarnet').classList.remove('active');
    document.getElementById('minBiotite').classList.remove('active');
    document.getElementById('minQuartz').classList.remove('active');
    
    if (mineralName === 'garnet') {
        document.getElementById('minGarnet').classList.add('active');
        state.birefringence = 0.000;
    } else if (mineralName === 'biotite') {
        document.getElementById('minBiotite').classList.add('active');
        state.birefringence = 0.045; // 흑운모의 높은 복굴절률
    } else if (mineralName === 'quartz') {
        document.getElementById('minQuartz').classList.add('active');
        state.birefringence = 0.009; // 석영의 복굴절률
    }
    
    // 복굴절 슬라이더 비활성화 여부 결정 (등방체는 0으로 고정)
    if (mineralName === 'garnet') {
        birefringenceSlider.disabled = true;
    } else {
        birefringenceSlider.disabled = false;
    }

    birefringenceSlider.value = state.birefringence;
    
    updateWaveStatusText();
    updateCalculations();
    updateSchematicUI();
}

// 7. 우측 탭 메뉴 전환
function switchTab(tabId) {
    state.activeTab = tabId;
    
    document.getElementById('tabSchematicBtn').classList.remove('active');
    document.getElementById('tabChartBtn').classList.remove('active');
    document.getElementById('tabTheoryBtn').classList.remove('active');
    
    document.getElementById('tabSchematic').classList.remove('active');
    document.getElementById('tabChart').classList.remove('active');
    document.getElementById('tabTheory').classList.remove('active');
    
    document.getElementById('tab' + tabId.charAt(0).toUpperCase() + tabId.slice(1) + 'Btn').classList.add('active');
    document.getElementById('tab' + tabId.charAt(0).toUpperCase() + tabId.slice(1)).classList.add('active');
}

// 8. 수치 연산 및 물리 계산 업데이트
function updateCalculations() {
    // 지연값 R = d * Δn * 1000 (nm)
    state.retardation = Math.round(state.thickness * state.birefringence * 1000);
    
    // UI 업데이트
    angleValueDisplay.innerText = state.rotationAngle + "°";
    currentAngleText.innerText = state.rotationAngle + "°";
    thicknessValue.innerText = state.thickness.toFixed(1) + " μm";
    birefringenceValue.innerText = state.birefringence.toFixed(3);
    
    infoRetardation.innerText = state.retardation + " nm";
    
    // 현재 지연 등급 분석
    let orderText = "";
    let statusText = "정상";
    
    if (state.birefringence === 0) {
        orderText = "없음 (등방성)";
        statusText = "완전 소광";
    } else {
        let r = state.retardation;
        if (r < 200) orderText = "1등급 철회색";
        else if (r < 400) orderText = "1등급 황색";
        else if (r < 550) orderText = "1등급 적색";
        else if (r < 750) orderText = "2등급 청록색";
        else if (r < 900) orderText = "2등급 황자색";
        else if (r < 1100) orderText = "3등급 녹자색";
        else orderText = "고차 백색";
        
        // 소광 위치 판별 (45도에서 최대, 90도 주기로 완전 소광)
        let modAngle = state.rotationAngle % 90;
        if (modAngle === 0) {
            statusText = "완전 소광 (0°)";
        } else if (modAngle < 5 || modAngle > 85) {
            statusText = "소광 진행 중";
        } else if (modAngle > 40 && modAngle < 50) {
            statusText = "최대 밝기 (45°)";
        } else {
            statusText = "간섭색 관찰";
        }
    }
    
    infoOrder.innerText = orderText;
    infoStatus.innerText = statusText;
    
    // 미셸-레비 차트 포인터 위치 조정
    // 가로 폭 0 ~ 1600 nm을 퍼센트로 환산
    let pointerPercent = Math.min((state.retardation / 1600) * 100, 100);
    chartPointer.style.left = pointerPercent + "%";
    
    updateWaveStatusText();
    updateSchematicUI();
}

// 8-2. 우측 현미경 광학 구조 모식도 UI 동적 갱신
function updateSchematicUI() {
    if (!schematicAnalyzer || !schematicMineralDesc || !analyzerDesc) return;
    let isPPL = state.nicolMode === 'PPL';
    let isIsotropic = state.currentMineral === 'garnet';
    
    if (isPPL) {
        schematicAnalyzer.classList.add('disabled');
        analyzerDesc.innerHTML = "제거됨<br>(빛 무제한 통과)";
    } else {
        schematicAnalyzer.classList.remove('disabled');
        analyzerDesc.innerHTML = "세로 ↕ 진동 방향<br>(직교 통과광 선별)";
    }
    
    if (isIsotropic) {
        schematicMineralDesc.innerHTML = "등방성: 복굴절이 일어나지 않음 (빛 굴절 방향 일정)";
    } else {
        schematicMineralDesc.innerHTML = "이방성: 상광선(O-ray)과 이상광선(E-ray)으로 복굴절 분리";
    }
}

// 9. 물리 텍스트 분석 자동 업데이트
function updateWaveStatusText() {
    if (!waveStatusTitle || !waveStatusDesc) return;
    
    let isPPL = state.nicolMode === 'PPL';
    
    if (state.currentMineral === 'garnet') {
        waveStatusTitle.innerHTML = `<i class="fa-solid fa-square-minus text-cyan"></i> 등방성 광물 (석류석) 거동 분석`;
        if (isPPL) {
            waveStatusDesc.innerHTML = `개방 니콜(PPL) 상태의 <strong>석류석</strong>은 광학적 등방성이므로 빛이 어느 방향으로나 균일한 속도로 통과합니다. 재물대를 회전시켜도 <strong>다색성(색 변화)이 전혀 관찰되지 않고</strong> 투명한 형태를 유지합니다.`;
        } else {
            waveStatusDesc.innerHTML = `직교 니콜(XPL) 상태입니다. 등방성 광물은 <strong>복굴절을 일으키지 않습니다.</strong> 하부 편광판을 통과한 빛의 진동방향이 변하지 않고 상부 편광판의 진동축에 완전히 가로막혀, <strong>회전 각도와 무관하게 항상 완전 소광(어두움) 상태</strong>를 유지합니다.`;
        }
    } else if (state.currentMineral === 'biotite') {
        waveStatusTitle.innerHTML = `<i class="fa-solid fa-yin-yang text-amber"></i> 흑운모(다색성 강) 거동 분석`;
        if (isPPL) {
            let modAngle = state.rotationAngle % 180;
            let extType = (modAngle > 75 && modAngle < 105) ? "연한 황색(최소 흡수)" : (modAngle < 15 || modAngle > 165) ? "진한 갈색(최대 흡수)" : "중간 흡수색";
            waveStatusDesc.innerHTML = `개방 니콜(PPL) 상태입니다. <strong>흑운모</strong>는 매우 뚜렷한 <strong>다색성(Pleochroism)</strong>을 가진 광물입니다. 현재 회전각에서 광물은 <strong>${extType}</strong>으로 보입니다. 광물의 편광 진동 축이 하부 편광판(가로)과 일치할 때 가장 어두운 갈색으로 변하게 됩니다.`;
        } else {
            waveStatusDesc.innerHTML = `직교 니콜(XPL) 상태입니다. 흑운모는 강한 갈색/황색의 간섭색을 지닙니다. 이방성 광물이므로 회전 시 90도 간격(0°, 90°, 180°, 270°)에서 진동 방향이 현미경 편광축과 일치해 <strong>완전 소광</strong>이 일어나고, 45도 방향에서 <strong>가장 화려한 간섭색</strong>을 뿜어냅니다.`;
        }
    } else if (state.currentMineral === 'quartz') {
        waveStatusTitle.innerHTML = `<i class="fa-solid fa-cube text-indigo"></i> 석영(간섭색 선명) 거동 분석`;
        if (isPPL) {
            waveStatusDesc.innerHTML = `개방 니콜(PPL) 상태입니다. <strong>석영</strong>은 광학적 이방성 광물이지만, 방향에 따른 빛의 흡수율 차이가 거의 없어 <strong>다색성이 나타나지 않고 무색투명</strong>하게 보입니다.`;
        } else {
            let r = state.retardation;
            waveStatusDesc.innerHTML = `직교 니콜(XPL) 상태입니다. 석영은 복굴절률이 낮아(0.009) 일반적으로 1등급의 회색~백황색 간섭색을 가집니다. 현재 설정된 두께(${state.thickness}μm) 기준 지연값은 <strong>${r}nm</strong>이며, 이에 매칭되는 <strong>${infoOrder.innerText}</strong>이 뷰파인더 중앙에 부드럽게 나타납니다. 90도 회전할 때마다 선명한 소광을 보입니다.`;
        }
    }
}

// 10. 미셸-레비 차트 배경 그리기
function drawMichelLevyBackground() {
    chartCanvas.width = 400;
    chartCanvas.height = 180;
    
    // 가로축 0 ~ 1600 nm을 돌며 색상 그라데이션 그리기
    for (let x = 0; x < chartCanvas.width; x++) {
        let rValue = (x / chartCanvas.width) * 1600;
        let color = getInterferenceColor(rValue);
        chartCtx.fillStyle = `rgb(${color.r}, ${color.g}, ${color.b})`;
        chartCtx.fillRect(x, 0, 1, chartCanvas.height);
    }
    
    // 차트 눈금선 및 라벨 그리기 (200nm 단위)
    chartCtx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    chartCtx.font = '9px Inter';
    chartCtx.textAlign = 'center';
    
    for (let r = 200; r < 1600; r += 200) {
        let x = (r / 1600) * chartCanvas.width;
        
        // 점선 세로선
        chartCtx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
        chartCtx.lineWidth = 1;
        chartCtx.setLineDash([3, 3]);
        chartCtx.beginPath();
        chartCtx.moveTo(x, 0);
        chartCtx.lineTo(x, chartCanvas.height);
        chartCtx.stroke();
        
        // 눈금 라벨
        chartCtx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        chartCtx.fillText(r + 'nm', x, chartCanvas.height - 10);
    }
}

// 11. 가상 편광현미경 뷰파인더 렌더링
function drawMicroscope() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const radius = 150;
    
    // A. 뷰파인더 내부 광원 배경색 (PPL: 백색광 / XPL: 어두운 소광 상태)
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    if (state.nicolMode === 'PPL') {
        ctx.fillStyle = '#1e293b'; // 부드러운 백라이트 느낌
        ctx.fill();
        
        // 광원 은은한 중심 원형 그라데이션
        let lightGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, radius);
        lightGrad.addColorStop(0, '#f8fafc');
        lightGrad.addColorStop(0.7, '#cbd5e1');
        lightGrad.addColorStop(1, '#94a3b8');
        ctx.fillStyle = lightGrad;
        ctx.fill();
    } else {
        ctx.fillStyle = '#05070c'; // 직교니콜 시 물리적 무광 흑색
        ctx.fill();
    }
    
    // B. 광물(Thin Section) 렌더링
    ctx.save();
    ctx.translate(cx, cy);
    // 라디안 각도로 회전
    let angleRad = state.rotationAngle * Math.PI / 180;
    ctx.rotate(angleRad);
    
    // 광물 드로잉
    drawMineral(ctx);
    
    ctx.restore();
    
    // C. 십자선 (Crosshair) 그리기
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.15)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([]);
    
    // 가로 십자선
    ctx.beginPath();
    ctx.moveTo(cx - radius, cy);
    ctx.lineTo(cx + radius, cy);
    ctx.stroke();
    
    // 세로 십자선
    ctx.beginPath();
    ctx.moveTo(cx, cy - radius);
    ctx.lineTo(cx, cy + radius);
    ctx.stroke();

    // D. 하부 편광판 진동 방향 인디케이터 (↔ 가로선, 파란색)
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.7)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx - radius + 15, cy);
    ctx.lineTo(cx + radius - 15, cy);
    ctx.stroke();
    
    // 가로 편광 화살표 머리
    ctx.fillStyle = 'rgba(59, 130, 246, 0.9)';
    drawArrowHead(ctx, cx - radius + 15, cy, Math.PI);
    drawArrowHead(ctx, cx + radius - 15, cy, 0);

    // E. 상부 편광판 진동 방향 인디케이터 (↕ 세로선, 빨간색 - XPL 모드에서만 표시)
    if (state.nicolMode === 'XPL') {
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.7)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(cx, cy - radius + 15);
        ctx.lineTo(cx, cy + radius - 15);
        ctx.stroke();
        
        ctx.fillStyle = 'rgba(239, 68, 68, 0.9)';
        drawArrowHead(ctx, cx, cy - radius + 15, -Math.PI/2);
        drawArrowHead(ctx, cx, cy + radius - 15, Math.PI/2);
    }
    
    // F. 뷰파인더 바깥 테두리 덮개 (현미경 경통 느낌 시뮬레이션)
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 14;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 7, 0, Math.PI * 2);
    ctx.stroke();
    
    // 둥근 가장자리 바깥 블랙 아웃
    ctx.strokeStyle = '#020408';
    ctx.lineWidth = 100;
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 57, 0, Math.PI * 2);
    ctx.stroke();
}

function drawArrowHead(context, x, y, angle) {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(-8, -4);
    context.lineTo(-8, 4);
    context.closePath();
    context.fill();
    context.restore();
}

// 광물 자체 드로잉
function drawMineral(context) {
    if (state.currentMineral === 'garnet') {
        // 석류석 (등방성 광물: 둥글둥글한 다각형 결정, 다색성 없음, XPL에서 항상 완전 소광)
        let baseColor = 'rgba(235, 215, 215, 0.85)'; // 1차 무색/연분홍
        
        if (state.nicolMode === 'XPL') {
            baseColor = 'rgba(0, 0, 0, 1)'; // 등방성이므로 XPL에선 완전히 검은 소광
        }
        
        context.fillStyle = baseColor;
        context.strokeStyle = 'rgba(100, 100, 110, 0.8)';
        context.lineWidth = 2.5;
        
        // 결정 12면체 단면 느낌의 비정형 8각형
        const pts = [
            {x: -60, y: -40}, {x: -20, y: -70}, {x: 40, y: -65}, {x: 75, y: -20},
            {x: 65, y: 45}, {x: 20, y: 75}, {x: -35, y: 65}, {x: -70, y: 15}
        ];
        
        context.beginPath();
        context.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
            context.lineTo(pts[i].x, pts[i].y);
        }
        context.closePath();
        context.fill();
        context.stroke();
        
        // 등방성 광물의 미세 크랙(균열선) 그리기
        context.strokeStyle = 'rgba(80, 80, 80, 0.6)';
        context.lineWidth = 1.2;
        
        // 비규칙적인 균열 렌더링
        context.beginPath();
        context.moveTo(-40, -10); context.bezierCurveTo(-20, -5, -10, 10, -20, 45);
        context.moveTo(20, -40); context.bezierCurveTo(15, -10, 35, 10, 50, 20);
        context.moveTo(-15, -45); context.bezierCurveTo(-5, -20, 15, -30, 25, -25);
        context.moveTo(-50, 25); context.bezierCurveTo(-15, 20, 10, 40, 0, 60);
        context.stroke();
        
    } else if (state.currentMineral === 'biotite') {
        // 흑운모 (이방성 광물, 강력한 다색성, 1방향 완전 쪼개짐 발달)
        let displayColor;
        let borderGlowColor = 'rgba(120, 80, 40, 0.4)';
        
        // 흑운모 자체 결정 주축과 하부 편광 진동 방향(가로)이 이루는 순수 물리 각도
        // 흑운모 판의 긴 축(0도)이 가로일 때 최대 흡수(갈색), 세로(90도)일 때 최소 흡수(옅은노랑)
        let angleRad = state.rotationAngle * Math.PI / 180;
        let cosFactor = Math.pow(Math.cos(angleRad), 2); // 0도, 180도 부근에서 1 / 90도에서 0
        
        if (state.nicolMode === 'PPL') {
            // 다색성 시뮬레이션: 연한 황적색(최소 흡수) ~ 아주 어두운 적갈색(최대 흡수)
            // LERP를 통한 부드러운 가중치 믹싱
            let r = Math.round(230 - cosFactor * 130); // 230(90도) -> 100(0도)
            let g = Math.round(195 - cosFactor * 140); // 195(90도) -> 55(0도)
            let b = Math.round(115 - cosFactor * 100); // 115(90도) -> 15(0도)
            displayColor = `rgb(${r}, ${g}, ${b})`;
        } else {
            // 직교 니콜(XPL) 상태의 흑운모 간섭색 시뮬레이션
            // 90도 주기 소광 계수
            let sin2theta = Math.pow(Math.sin(2 * angleRad), 2); // 45, 135도에서 1 / 0, 90도에서 0
            
            // 흑운모 고유의 강한 갈색빛 간섭색 적용
            let r = Math.round(220 * sin2theta);
            let g = Math.round(140 * sin2theta);
            let b = Math.round(40 * sin2theta);
            displayColor = `rgb(${r}, ${g}, ${b})`;
            borderGlowColor = `rgba(${r}, ${g}, ${b}, 0.2)`;
        }
        
        context.fillStyle = displayColor;
        context.strokeStyle = 'rgba(75, 45, 20, 0.85)';
        context.lineWidth = 2.5;
        
        // 길쭉한 판상 육각형 결정 구조
        context.beginPath();
        context.moveTo(-85, -30);
        context.lineTo(-20, -55);
        context.lineTo(65, -50);
        context.lineTo(85, 25);
        context.lineTo(25, 55);
        context.lineTo(-60, 48);
        context.closePath();
        context.fill();
        context.stroke();
        
        // 흑운모 특유의 한 방향(수평 방향)의 평행 쪼개짐(Cleavage) 줄무늬 렌더링
        context.strokeStyle = state.nicolMode === 'PPL' 
            ? 'rgba(75, 45, 20, 0.35)' 
            : 'rgba(255, 255, 255, 0.15)';
        context.lineWidth = 1.0;
        
        for (let y = -40; y <= 40; y += 7) {
            context.beginPath();
            // 결정 경계 내부에서만 라인이 그려지도록 임의로 폭 조절
            let xOffset = 70 - Math.abs(y) * 0.6;
            context.moveTo(-xOffset, y);
            context.lineTo(xOffset, y);
            context.stroke();
        }
        
    } else if (state.currentMineral === 'quartz') {
        // 석영 (이방성 광물, 다색성 없음, XPL에서 두께와 복굴절률에 의한 간섭색 시뮬레이션)
        let displayColor;
        let borderGlowColor = 'rgba(255,255,255,0.1)';
        let angleRad = state.rotationAngle * Math.PI / 180;
        
        if (state.nicolMode === 'PPL') {
            // 석영은 다색성이 없으므로 항상 맑고 투명한 무색
            displayColor = 'rgba(240, 245, 250, 0.75)';
        } else {
            // XPL 상태: 복굴절에 의한 간섭색 & 90도 주기 소광 적용
            // 90도 주기의 밝기 제어
            let sin2theta = Math.pow(Math.sin(2 * angleRad), 2);
            
            // 미셸-레비 차트로부터 계산된 원색 추출
            let pureIntColor = getInterferenceColor(state.retardation);
            
            // 소광 계수 sin2theta를 투과광 성분에 매핑 (소광 시 완전 흑색화)
            let r = Math.round(pureIntColor.r * sin2theta);
            let g = Math.round(pureIntColor.g * sin2theta);
            let b = Math.round(pureIntColor.b * sin2theta);
            displayColor = `rgb(${r}, ${g}, ${b})`;
            borderGlowColor = `rgba(${r}, ${g}, ${b}, 0.25)`;
        }
        
        // 석영 결정 모양 (깨끗하고 아름다운 육각 단면 모양 결정)
        context.fillStyle = displayColor;
        context.strokeStyle = 'rgba(120, 135, 150, 0.8)';
        context.lineWidth = 2.5;
        
        context.beginPath();
        context.moveTo(-50, -50);
        context.lineTo(10, -75);
        context.lineTo(70, -35);
        context.lineTo(60, 45);
        context.lineTo(-10, 70);
        context.lineTo(-70, 25);
        context.closePath();
        context.fill();
        context.stroke();
        
        // 석영 결정 내부의 아주 옅은 성장 무늬 또는 맑은 텍스처
        context.strokeStyle = state.nicolMode === 'PPL'
            ? 'rgba(255, 255, 255, 0.6)'
            : 'rgba(255, 255, 255, 0.2)';
        context.lineWidth = 0.8;
        context.beginPath();
        // 안쪽에 유사한 크기의 작은 육각형 테두리(성장대) 그리기
        context.moveTo(-35, -35);
        context.lineTo(7, -52);
        context.lineTo(49, -24);
        context.lineTo(42, 31);
        context.lineTo(-7, 49);
        context.lineTo(-49, 17);
        context.closePath();
        context.stroke();
    }

    // 2. 가상 뷰파인더 광물 위에 상광선(O-ray)과 이상광선(E-ray)의 진동 방향 화살표 그리기 (이방성일 때만, 글씨 제외)
    if (state.currentMineral !== 'garnet') {
        context.save();
        
        // 소광 상태(완전 어두움)에서도 화살표가 항상 쨍하게 튀도록 드롭 섀도우 효과 설정
        context.shadowColor = '#000000';
        context.shadowBlur = 6;
        context.lineWidth = 3.0; // 화살표 선 두께 강화

        // 상광선 (O-ray): 강렬한 형광 청록색 (#00f3ff)
        context.strokeStyle = '#00f3ff';
        context.fillStyle = '#00f3ff';
        context.beginPath();
        context.moveTo(-50, 0);
        context.lineTo(50, 0);
        context.stroke();
        drawArrowHead(context, -50, 0, Math.PI);
        drawArrowHead(context, 50, 0, 0);

        // 이상광선 (E-ray): 강렬한 형광 오렌지색 (#ff9f00)
        context.strokeStyle = '#ff9f00';
        context.fillStyle = '#ff9f00';
        context.beginPath();
        context.moveTo(0, -50);
        context.lineTo(0, 50);
        context.stroke();
        drawArrowHead(context, 0, -50, -Math.PI/2);
        drawArrowHead(context, 0, 50, Math.PI/2);

        context.restore();
    }
}

// 12. 파동 시뮬레이션 애니메이션 그리기 (Wave Physics Visualizer)
function drawWave() {
    waveCtx.clearRect(0, 0, waveCanvas.width, waveCanvas.height);
    
    const w = waveCanvas.width;
    const h = waveCanvas.height;
    const midY = h / 2 - 15;
    
    // 경계 구역 설정 (4분할)
    const xBorder1 = w * 0.22; // 하부 편광판 위치
    const xBorder2 = w * 0.44; // 광물 박편 시작 위치
    const xBorder3 = w * 0.70; // 광물 박편 끝 위치 (상부 편광판 위치)
    
    // A. 수직 구분선 및 인프라 구조 그리기
    waveCtx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    waveCtx.lineWidth = 1;
    waveCtx.setLineDash([4, 4]);
    
    // 각 물리 파트 세로선
    waveCtx.beginPath();
    waveCtx.moveTo(xBorder1, 0); waveCtx.lineTo(xBorder1, h);
    waveCtx.moveTo(xBorder2, 0); waveCtx.lineTo(xBorder2, h);
    waveCtx.moveTo(xBorder3, 0); waveCtx.lineTo(xBorder3, h);
    waveCtx.stroke();
    waveCtx.setLineDash([]);
    
    // 텍스트 라벨링
    waveCtx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    waveCtx.font = '10px Inter';
    waveCtx.textAlign = 'center';
    waveCtx.fillText('하부 편광판', xBorder1, 20);
    waveCtx.fillText('광물 진입', xBorder2, 20);
    waveCtx.fillText('상부 편광판 (니콜)', xBorder3, 20);
    
    // B. 파동 상태별 렌더링
    state.wavePhase += 0.15; // 파동 전파 위상 갱신
    
    let isPPL = state.nicolMode === 'PPL';
    let isIsotropic = state.currentMineral === 'garnet';
    let rotationRad = state.rotationAngle * Math.PI / 180;
    
    // 광물 결정 내부 굴절 축 각도 효과 반영
    let sin2theta = Math.sin(2 * rotationRad);
    let cos2theta = Math.cos(2 * rotationRad);
    
    // 캔버스 드로잉 루프
    waveCtx.lineWidth = 2;
    
    // 1구역: 자연광 (하부 편광 전, 사방으로 무작위 진동하는 파동)
    waveCtx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
    waveCtx.beginPath();
    for (let x = 0; x <= xBorder1; x += 2) {
        let yOffset = Math.sin(x * 0.08 - state.wavePhase) * 18;
        // 자연광 시뮬레이션을 위해 서로 다른 위상과 진폭의 3D 성분을 겹쳐 그림
        let yOffset2 = Math.cos(x * 0.12 - state.wavePhase * 1.5) * 12;
        if (x === 0) waveCtx.moveTo(x, midY + yOffset);
        else waveCtx.lineTo(x, midY + (yOffset + yOffset2)/1.5);
    }
    waveCtx.stroke();
    
    // 2구역: 하부 편광판 통과 후 (선편광, 가로 방향 ↔ 진동)
    waveCtx.strokeStyle = 'var(--polarizer-color)';
    waveCtx.beginPath();
    for (let x = xBorder1; x <= xBorder2; x += 2) {
        // 단일 방향(가로 진동)의 사인파 렌더링
        let yVal = Math.sin(x * 0.08 - state.wavePhase) * 25;
        if (x === xBorder1) waveCtx.moveTo(x, midY + yVal);
        else waveCtx.lineTo(x, midY + yVal);
    }
    waveCtx.stroke();
    
    // 3구역: 광물 결정 내부 진행
    if (isIsotropic) {
        // 등방체: 복굴절 없음, 그냥 2구역의 선편광 파동이 속도 감쇄 없이 진행
        waveCtx.strokeStyle = 'var(--polarizer-color)';
        waveCtx.beginPath();
        for (let x = xBorder2; x <= xBorder3; x += 2) {
            let yVal = Math.sin(x * 0.08 - state.wavePhase) * 25;
            if (x === xBorder2) waveCtx.moveTo(x, midY + yVal);
            else waveCtx.lineTo(x, midY + yVal);
        }
        waveCtx.stroke();
    } else {
        // 이방체: 복굴절 발생! 빛이 빠른 광선(Fast ray)과 느린 광선(Slow ray)으로 분할됨.
        // 두 광선 사이에 미세한 위상 차이(Retardation 효과) 묘사
        let phaseShift = (state.retardation / 300) * Math.PI; // 지연값에 따른 위상차 변환
        
        // 빠른 광선 (Fast Ray, 녹색/황색선)
        waveCtx.strokeStyle = 'rgba(245, 158, 11, 0.8)';
        waveCtx.beginPath();
        for (let x = xBorder2; x <= xBorder3; x += 2) {
            // 각도 회전에 따른 분해 진폭 결정
            let amplitude = 22 * Math.abs(cos2theta);
            let yVal = Math.sin(x * 0.08 - state.wavePhase) * amplitude;
            if (x === xBorder2) waveCtx.moveTo(x, midY + yVal);
            else waveCtx.lineTo(x, midY + yVal);
        }
        waveCtx.stroke();
        
        // 느린 광선 (Slow Ray, 마젠타/하늘색선 - 위상 지연 적용)
        waveCtx.strokeStyle = 'rgba(6, 182, 212, 0.8)';
        waveCtx.beginPath();
        for (let x = xBorder2; x <= xBorder3; x += 2) {
            let amplitude = 22 * Math.abs(sin2theta);
            // phaseShift만큼의 시간적 지연 반영
            let yVal = Math.sin(x * 0.08 - state.wavePhase - phaseShift) * amplitude;
            if (x === xBorder2) waveCtx.moveTo(x, midY + yVal);
            else waveCtx.lineTo(x, midY + yVal);
        }
        waveCtx.stroke();
    }
    
    // 4구역: 최종 투과광 (상부 편광판 통과 후)
    if (isPPL) {
        // 개방 니콜(PPL): 상부 편광판이 없으므로 광물에서 빠져나온 빛의 파동이 그대로 진행
        waveCtx.strokeStyle = 'var(--polarizer-color)';
        if (!isIsotropic) {
            // 이방성일 경우 최종 합성파를 부드러운 하이브리드 파동으로 표시
            waveCtx.strokeStyle = 'rgba(168, 85, 247, 0.9)'; // 보라색
        }
        waveCtx.beginPath();
        for (let x = xBorder3; x <= w; x += 2) {
            let yVal = 0;
            if (isIsotropic) {
                yVal = Math.sin(x * 0.08 - state.wavePhase) * 25;
            } else {
                let phaseShift = (state.retardation / 300) * Math.PI;
                let fastComp = Math.sin(x * 0.08 - state.wavePhase) * 22 * Math.abs(cos2theta);
                let slowComp = Math.sin(x * 0.08 - state.wavePhase - phaseShift) * 22 * Math.abs(sin2theta);
                yVal = fastComp + slowComp;
            }
            if (x === xBorder3) waveCtx.moveTo(x, midY + yVal);
            else waveCtx.lineTo(x, midY + yVal);
        }
        waveCtx.stroke();
    } else {
        // 직교 니콜(XPL): 상부 편광판이 삽입됨(세로 방향 진동만 통과)
        waveCtx.strokeStyle = 'var(--analyzer-color)';
        waveCtx.beginPath();
        
        for (let x = xBorder3; x <= w; x += 2) {
            let yVal = 0;
            if (isIsotropic) {
                // 등방체는 XPL에서 진폭이 완전히 0이 됨 (완전 소광)
                yVal = 0;
            } else {
                // 이방체는 두 광선(Fast, Slow)의 상부 편광축(세로) 사영 성분이
                // 시간차(위상차)에 의해 서로 보강 또는 상쇄 간섭을 일으켜 투과함
                let phaseShift = (state.retardation / 300) * Math.PI;
                
                // 두 직교 위상 성분이 상부 편광판(세로) 위에서 보강/상쇄하는 원리 수식 모델
                // 90도 회전 시 소광(sin 2theta 비례) 및 위상차 간섭 계수 반영
                let intensityFactor = Math.sin(2 * rotationRad) * Math.sin(phaseShift / 2);
                let finalAmplitude = 25 * intensityFactor;
                
                yVal = Math.sin(x * 0.08 - state.wavePhase) * finalAmplitude;
            }
            
            if (x === xBorder3) waveCtx.moveTo(x, midY + yVal);
            else waveCtx.lineTo(x, midY + yVal);
        }
        waveCtx.stroke();
    }
}

// 13. 메인 렌더링 프레임 루프
function animate() {
    drawMicroscope();
    
    requestAnimationFrame(animate);
}
