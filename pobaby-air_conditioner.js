class PobabyAirConditionerCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._config = {};
    this._entity = null;
    this._lastState = null;
    this._isAnimating = false;
    this._currentPeriod = 'today'; // 当前显示的时间维度：today, week, tendays
  }

  setConfig(config) {
    if (!config.entity) {
      throw new Error('请指定空调实体');
    }
    
    // 创建新的配置对象，避免修改只读对象
    const processedConfig = { ...config };
    
    this._config = processedConfig;
    
    // 初始化用电量实体
    this._powerEntity = null;
  }

  set hass(hass) {
    this._hass = hass;
    const newEntity = hass.states[this._config.entity];
    
    // 检查用电量实体
    if (this._config.power_entity) {
      this._powerEntity = hass.states[this._config.power_entity];
    }
    
    // 只在实体状态发生变化时才刷新
    if (!this._entity || this._entity.state !== newEntity.state || 
        this._entity.attributes.hvac_mode !== newEntity.attributes.hvac_mode ||
        this._entity.attributes.temperature !== newEntity.attributes.temperature ||
        this._entity.attributes.fan_mode !== newEntity.attributes.fan_mode) {
      this._entity = newEntity;
      this._render();
    }
    
    // 立即更新使用情况统计（修复延迟问题）
    if (this._entity && this._entity.state === 'off') {
      this._updateUsageStats();
    }
  }

  _render() {
    if (!this._entity) return;

    const state = this._entity.state;  // 如: 'cool', 'heat', 'off' 等
    const attributes = this._entity.attributes;
    
    // 检查是否是状态变化（用于动画）
    const isStateChange = this._lastState && this._lastState !== state;
    this._lastState = state;
    
    // 获取当前模式
    const mode = state;  // 状态就是模式
    const currentTemp = attributes.current_temperature || 0;
    const targetTemp = attributes.temperature || 0;
    const fanMode = attributes.fan_mode || 'auto';
    const swingMode = attributes.swing_mode || 'off';
    const isOn = state !== 'off';
    
    // 获取卡片宽度
    const cardWidth = this._config.width || 'calc(100vw - 10px)';
    
    // 获取可用的风速模式
    const fanModes = this._getAvailableFanModes(attributes);
    // 获取可用的摆风模式
    const swingModes = this._getAvailableSwingModes(attributes);
    
    // 设置图片显示逻辑
    const showOffImage = (mode === 'off');
    const showCoolImage = (mode === 'cool');
    const showHeatImage = (mode === 'heat');
    const showOnImage = isOn; // 所有开启状态都显示on图片
    const showDryImage = (mode === 'dry');
    const showFanImage = (mode === 'fan_only' || mode === 'fan');

    // 根据状态设置进度条颜色
    let progressGradient;
    if (mode === 'off') {
      progressGradient = 'linear-gradient(to top, #9e9e9e, #757575, #616161)';
    } else if (mode === 'cool') {
      progressGradient = 'linear-gradient(to top, #4fc3f7, #29b6f6, #0288d1)';
    } else if (mode === 'heat') {
      progressGradient = 'linear-gradient(to top, #ff9800, #f57c00, #e65100)';
    } else if (mode === 'dry') {
      progressGradient = 'linear-gradient(to top, #4db6ac, #26a69a, #00897b)';
    } else if (mode === 'auto') {
      progressGradient = 'linear-gradient(to top, #66bb6a, #4caf50, #388e3c)';
    } else if (mode === 'fan_only' || mode === 'fan') {
      progressGradient = 'linear-gradient(to top, #90caf9, #64b5f6, #42a5f5)';
    } else {
      // 默认使用蓝色渐变（适用于其他未定义的模式）
      progressGradient = 'linear-gradient(to top, #4fc3f7, #29b6f6, #03a9f4)';
    }

    // 根据模式设置卡片背景色和激活按钮颜色
    let cardBackgroundColor = 'rgba(213, 245, 227, 0.3)';
    let activeButtonColor = '#1a237e';
    
    if (mode === 'cool') {
      cardBackgroundColor = 'rgba(49,139,212,0.7)';
      activeButtonColor = '#0288d1';
    } else if (mode === 'auto') {
      cardBackgroundColor = 'rgba(166,215,168,0.7)';
      activeButtonColor = '#388e3c';
    } else if (mode === 'dry') {
      cardBackgroundColor = 'rgba(255,204,128,0.7)';
      activeButtonColor = '#00897b';
    } else if (mode === 'heat') {
      cardBackgroundColor = 'rgba(255,183,145,0.7)';
      activeButtonColor = '#e65100';
    } else if (mode === 'fan_only') {
      cardBackgroundColor = 'rgba(128,222,234,0.7)';
      activeButtonColor = '#42a5f5';
    }

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          --active-button-color: ${activeButtonColor};
        }
        
        .pobaby-ac-card {
          width: ${cardWidth};
          height: auto;
          margin: 0 auto;
          padding: 10px;
          background: ${cardBackgroundColor};
          border-radius: 20px;
          box-shadow: 0 4px 8px 0 rgba(0, 0, 0, 0.2), 0 6px 20px 0 rgba(0, 0, 0, 0.59);
          font-family: var(--primary-font-family, sans-serif);
          position: relative;
          overflow: hidden;
          display: inline-block;
          max-width: 100%;
          box-sizing: border-box;
        }
        
        .ac-background {
          position: absolute;
          top: 0px;
          right: 0;
          width: 100%;
          height: 100%;
          background: ${state === 'off' ? 'var(--name-background-color, rgba(16, 15, 16, 0.8))' : 'transparent'};
          z-index: -1;
        }
        
        .ac-image-container {
          position: absolute;
          top: -22px;
          right: 55px;
          width: 55%;
          height: 200px; /* 固定图片高度 */
          background-size: contain;
          background-position: right center;
          background-repeat: no-repeat;
          z-index: 0;
          pointer-events: none;
        }
        
        .ac-image-off {
          background-image: url('/local/pobaby-air_conditioner/off.png');
          opacity: ${showOffImage ? 1 : 0};
        }
        
        .ac-image-cool {
          background-image: url('/local/pobaby-air_conditioner/cool.png');
          opacity: ${showCoolImage ? 1 : 0};
        }
        
        .ac-image-heat {
          background-image: url('/local/pobaby-air_conditioner/heat.png');
          opacity: ${showHeatImage ? 1 : 0};
        }
        
        .ac-image-on {
          background-image: url('/local/pobaby-air_conditioner/on.png');
          opacity: ${showOnImage ? 1 : 0};
        }
        
        .ac-image-dry {
          background-image: url('/local/pobaby-air_conditioner/on.png');
          opacity: ${showDryImage ? 1 : 0};
        }
        
        .ac-image-fan {
          background-image: url('/local/pobaby-air_conditioner/on.png');
          opacity: ${showFanImage ? 1 : 0};
        }
        
        .ac-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 5px;
          z-index: 1;
          position: relative;
        }
        
        .ac-name {
          font-size: 19px;
          font-weight: 600;
          text-shadow: 1px 1px 2px rgba(16, 15, 16, 0.8);
          color: var(--primary-text-color, #fff);
          margin-top: 5px;
        }
        
        .usage-display {
          background: ${progressGradient};
          border-radius: 8px 0 8px 8px;
          backdrop-filter: blur(5px);
          cursor: pointer;
          transition: all 0.3s ease;
          min-width: 135px;
          text-align: center;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3), 
                      0 0 20px rgba(255,255,255,0.3) inset,
                      0 2px 4px rgba(0,0,0,0.4);
          position: absolute;
          top: 29px;
          right: -36px;
          transform: rotate(30deg) translate(25px, -15px);
          z-index: 2;
          padding: 8px 12px;
          transform-origin: top right;
          border: 1px solid rgba(255, 255, 255, 0.2);
        }
        
        .usage-display::before {
          content: '';
          position: absolute;
          top: 0;
          right: 0;
          width: 0;
          height: 0;
          border-style: solid;
          border-width: 0 20px 20px 0;
          border-color: transparent rgba(255, 255, 255, 0.6) transparent transparent;
          z-index: -1;
        }
        
        .usage-display::after {
          content: '';
          position: absolute;
          top: -1px;
          right: -1px;
          width: 0;
          height: 0;
          border-style: solid;
          border-width: 0 18px 18px 0;
          border-color: transparent rgba(255, 255, 255, 0.8) transparent transparent;
          z-index: -1;
        }
        
        .usage-display:hover {
          background: ${mode === 'cool' ? 'linear-gradient(135deg, rgba(79, 195, 247, 0.8), rgba(41, 182, 246, 0.6))' : 
                          mode === 'heat' ? 'linear-gradient(135deg, rgba(255, 152, 0, 0.8), rgba(245, 124, 0, 0.6))' : 
                          mode === 'dry' ? 'linear-gradient(135deg, rgba(77, 182, 172, 0.8), rgba(38, 166, 154, 0.6))' : 
                          mode === 'auto' ? 'linear-gradient(135deg, rgba(102, 187, 106, 0.8), rgba(76, 175, 80, 0.6))' : 
                          mode === 'fan_only' ? 'linear-gradient(135deg, rgba(144, 202, 249, 0.8), rgba(100, 181, 246, 0.6))' : 
                          mode === 'off' ? 'linear-gradient(135deg, rgba(158, 158, 158, 0.8), rgba(117, 117, 117, 0.6))' : 
                          'linear-gradient(135deg, rgba(79, 195, 247, 0.8), rgba(41, 182, 246, 0.6))'};
          transform: rotate(30deg) translate(25px, -15px) scale(1.1);
          box-shadow: 0 6px 20px rgba(0, 0, 0, 0.4), 
                      0 0 30px rgba(255,255,255,0.4) inset,
                      0 4px 8px rgba(0,0,0,0.5);
          border: 1px solid rgba(255, 255, 255, 0.4);
        }
        
        .usage-display:active {
          transform: rotate(30deg) translate(25px, -15px) scale(0.95);
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
        }
        
        .usage-period-label {
          font-size: 10px;
          font-weight: bold;
          color: #fff;
          text-shadow: 0 1px 2px rgba(0, 0, 0, 0.8),
                      0 0 10px rgba(255, 255, 255, 0.5);
          margin-bottom: -5px;
          letter-spacing: 0.5px;
        }
        
        .usage-hours {
          font-size: 11px;
          font-weight: 900;
          color: rgba(255, 255, 255, 0.95);
          text-shadow: 0 2px 4px rgba(0, 0, 0, 0.8),
                      0 0 15px rgba(255, 255, 255, 0.6);
          letter-spacing: 0.5px;
        }
        
        .temperature-display {
          margin-top: -20px;
          font-weight: 600;
          font-family: montserrat;
          text-shadow: 0 4px 6px rgba(0, 0, 0, 0.3), 0 6px 10px rgba(0, 0, 0, 0.5);
          color: #fff;
        }
        
        .temp-value {
          font-size: 40px;
        }
        
        .temp-unit {
          font-size: 20px;
          vertical-align: super;
        }
        
        .ac-controls {
          position: relative;
          z-index: 1;
          margin-top: 5px;
          display: flex;
          gap: 5px;
          align-items: flex-start;
        }
        
        .control-panel {
          display: flex;
          flex-direction: column;
          gap: 10px;
          flex: 1;
        }
        
        .control-section {
          display: flex;
          align-items: flex-start;
          gap: 5px;
        }
        
        .control-label {
          font-size: 11px;
          font-weight: bold;
          color: #fff;
          background: none;
          box-shadow: none;
          text-align: left;
          padding: 0px;
          min-width: 30px;
          margin-top: 6px;
        }
        
        .mode-buttons {
          display: grid;
          grid-template-columns: repeat(8, 32px);
          column-gap: 4px;
          justify-items: start;
          align-items: start;
        }
        
        .fan-buttons {
          display: grid;
          grid-template-columns: repeat(8, 32px);
          gap: 4px;
          align-items: start;
          justify-content: start;
        }
        
        .swing-buttons {
          display: grid;
          grid-template-columns: repeat(8, 32px);
          gap: 0px;
          align-items: start;
          justify-content: start;
        }
        
        .feature-buttons {
          display: grid;
          grid-template-columns: repeat(8, 32px);
          column-gap: 4px;
          justify-items: start;
          align-items: start;
        }
        
        .imported-card {
          grid-column: span 8;
          width: 100%;
          margin-top: 10px;
          border-radius: 8px;
          overflow: hidden;
          background: rgba(255, 255, 255, 0.1);
          border: 1px solid rgba(255, 255, 255, 0.2);
        }
        
        .control-button {
          border-radius: 5px;
          background-color: rgba(255,255,255,0.08);
          color: #ccc;
          font-weight: bold;
          border: none;
          touch-action: manipulation;
          cursor: pointer;
          user-select: none;
          text-align: center;
          font-size: 13px;
          transition: all 0.3s ease;
          padding: 0 6px;
          width: 28px;
          height: 28px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        
        .control-button.active {
          background-color: var(--active-button-color, #1a237e);
          color: #fff;
          font-weight: bolder;
          border: 2px solid #82b1ff;
        }
        
        .control-button:hover {
          background-color: rgba(255,255,255,0.2);
        }
        
        .feature-button {
          width: 32px;
          height: 28px;
          border-radius: 5px;
          background-color: rgba(255,255,255,0.08);
          color: #ccc;
          font-weight: bold;
          border: none;
          touch-action: manipulation;
          cursor: pointer;
          user-select: none;
          text-align: center;
          font-size: 11px;
          transition: all 0.3s ease;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        
        .feature-button ha-icon {
          width: 16px;
          height: 16px;
          --mdc-icon-size: 16px;
        }
        
        .control-button ha-icon {
          width: 16px;
          height: 16px;
          --mdc-icon-size: 16px;
        }
        
        .feature-button.active {
          background-color: var(--active-button-color, #1a237e);
          color: #fff;
          font-weight: bolder;
          border: 2px solid #82b1ff;
        }
        
        .feature-button:hover {
          background-color: rgba(255,255,255,0.2);
        }
        
        .usage-info {
          margin-top: 15px;
          padding: 10px;
          background: rgba(0, 0, 0, 0.2);
          border-radius: 8px;
          text-align: center;
          color: #fff;
          font-size: 13px;
        }
        
        .usage-info .usage-title {
          font-weight: bold;
          margin-bottom: 8px;
          font-size: 14px;
        }
        
        .usage-info .usage-stats {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        
        .usage-info .usage-period {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 12px;
        }
        
        .usage-info .period-label {
          font-weight: bold;
          min-width: 50px;
          text-align: left;
        }
        
        .usage-info .usage-value {
          font-weight: bold;
          color: #4fc3f7;
          margin-right: 8px;
        }
        
        .usage-info .usage-duration {
          color: #66bb6a;
          font-weight: bold;
        }
        
        .usage-info .usage-power {
          color: #ff9800;
          font-weight: bold;
          margin-left: 8px;
        }
        
        /* 动画样式 */
        .control-section, .temperature-control, .usage-info {
          transition: all 0.4s ease-in-out;
        }
        
        .control-section.hidden, .temperature-control.hidden, .usage-info.hidden {
          opacity: 0;
          max-height: 0;
          overflow: hidden;
          margin: 0;
          padding: 0;
          transform: translateY(-10px);
        }
        
        .control-section.visible, .temperature-control.visible, .usage-info.visible {
          opacity: 1;
          max-height: 200px;
          transform: translateY(0);
        }
        
        .ac-background {
          transition: background 0.5s ease-in-out;
        }
        
        .temp-progress {
          transition: height 0.3s ease, background 0.5s ease;
        }
        
        .ac-image-container {
          transition: opacity 0.5s ease-in-out;
        }
        
        .temperature-control {
          transition: all 0.4s ease-in-out;
        }
        
        .temperature-control.hidden {
          opacity: 0;
          transform: scale(0.8) translateX(20px);
          width: 0;
          margin: 0;
        }
        
        .temperature-control.visible {
          opacity: 1;
          transform: scale(1) translateX(0);
        }
        
        .temperature-control {
          width: 40px;
          height: 160px;
          border-radius: 20px;
          background: rgba(0, 0, 0, 0.3);
          border: 1px solid rgba(255, 255, 255, 0.2);
          position: relative;
          overflow: hidden;
          margin-top: -45px;
          cursor: pointer;
          user-select: none;
          flex-shrink: 0;
        }
        
        .temp-progress {
          position: absolute;
          bottom: 0;
          left: 0;
          right: 0;
          height: ${((targetTemp - (attributes.min_temp || 16)) / ((attributes.max_temp || 30) - (attributes.min_temp || 16))) * 100}%;
          background: ${progressGradient};
          transition: height 0.3s ease, background 0.3s ease;
          border-radius: 0 0 12px 12px;
          box-shadow: 0 0 20px rgba(255,255,255,0.3) inset;
        }
        
        .temp-progress::before {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 20px;
          background: linear-gradient(to bottom, rgba(255,255,255,0.3), transparent);
        }
        
        .temp-control-display {
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          font-size: 24px;
          font-weight: 700;
          color: #fff;
          text-shadow: 0 0 8px rgba(0,0,0,0.8);
          z-index: 2;
          pointer-events: none;
          text-align: center;
          line-height: 1.2;
        }
        
        .temp-control-value {
          display: block;
          font-size: 20px;
          font-weight: 700;
        }
        
        .temp-control-unit {
          display: block;
          font-size: 14px;
          font-weight: 500;
          margin-top: -2px;
        }
        
        .temp-scale {
          position: absolute;
          left: 17px;
          top: 0;
          bottom: 0;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          align-items: center;
          font-size: 0px;
          color: rgba(255,255,255,0.7);
          font-weight: 500;
          pointer-events: none;
          width: 1px;
        }
        
        .temp-scale span {
          writing-mode: vertical-rl;
          transform: rotate(180deg);
        }
        
        .temp-arrow {
          position: absolute;
          left: 50%;
          transform: translateX(-50%);
          font-size: 20px;
          color: rgba(255,255,255,0.8);
          z-index: 3;
          pointer-events: none;
          transition: opacity 0.3s ease;
        }
        
        .temp-arrow.up {
          top: 5px;
        }
        
        .temp-arrow.down {
          bottom: 5px;
        }
        
        .temperature-control:hover .temp-arrow {
          opacity: 1;
        }
        
        .temperature-control:active {
          transform: scale(0.98);
        }
        
        /* 网页显示区域样式 */
        .webpage-section {
          margin-top: 20px;
          width: 100%;
          border-radius: 12px;
          overflow: visible;
          background: rgba(255, 255, 255, 0.1);
          border: 1px solid rgba(255, 255, 255, 0.2);
          transition: all 0.3s ease;
          position: relative;
        }
        
        .webpage-section:hover {
          transform: translateY(-2px);
          box-shadow: 0 4px 15px rgba(0, 0, 0, 0.2);
        }
        
        .webpage-container {
          width: 101%;
          height: 100%;
          border-radius: 12px;
          overflow: hidden;
          display: flex;
          justify-content: center;
          align-items: flex-start;
        }
        
        .webpage-container iframe {
          width: 109%;
          height: 410px;
          border: none;
          border-radius: 0;
          display: block;
        }
        
        @media (max-width: 480px) {
          .pobaby-ac-card {
            width: 100%;
            max-width: 430px;
            height: auto;
            min-height: 216px;
          }
          
          .mode-buttons, .fan-buttons, .feature-buttons {
            grid-template-columns: repeat(8, auto);
            row-gap: 5px;
          }
          
          .temperature-control {
            position: relative;
            top: 0;
            right: 0;
            margin-top: -45px;
            width: 40px;
            height: 160px;
            flex-direction: row;
          }
          
          .webpage-section {
            margin-top: 15px;
          }
          
          .webpage-container iframe {
            height: 250px;
          }
        }
      </style>
      
      <div class="pobaby-ac-card">
        <div class="ac-background"></div>
        <div class="ac-image-container ac-image-off"></div>
        <div class="ac-image-container ac-image-cool"></div>
        <div class="ac-image-container ac-image-heat"></div>
        <div class="ac-image-container ac-image-on"></div>
        <div class="ac-image-container ac-image-dry"></div>
        <div class="ac-image-container ac-image-fan"></div>
        
        <div class="ac-header">
          <div class="ac-name">${this._config.name || '空调'}</div>
          ${state !== 'off' ? `
            <div class="usage-display" id="usage-display">
              <div class="usage-period-label" id="usage-period-label">今日</div>
              <div class="usage-hours" id="usage-hours">0.0小时</div>
            </div>
          ` : ''}
        </div>
        
        <div class="temperature-display">
          <span class="temp-value">${currentTemp}</span><span class="temp-unit">°C</span>
        </div>
        
        <div class="ac-controls">
          <div class="control-panel">
            <div class="control-section">
              <div class="control-label">模式：</div>
              <div class="mode-buttons">
                <button class="control-button ${mode === 'off' ? 'active' : ''}" data-mode="off">关</button>
                <button class="control-button ${mode === 'cool' ? 'active' : ''}" data-mode="cool">❄️</button>
                <button class="control-button ${mode === 'heat' ? 'active' : ''}" data-mode="heat">🔥</button>
                <button class="control-button ${mode === 'dry' ? 'active' : ''}" data-mode="dry">💧</button>
                <button class="control-button ${mode === 'fan_only' ? 'active' : ''}" data-mode="fan_only">🌀</button>
                <button class="control-button ${mode === 'auto' ? 'active' : ''}" data-mode="auto">A</button>
              </div>
            </div>
            
            ${mode !== 'off' ? `
              <div class="control-section visible">
                <div class="control-label">风速：</div>
                <div class="fan-buttons">
                  ${fanModes.map(fanModeOption => `
                    <button class="control-button ${fanMode === fanModeOption ? 'active' : ''}" 
                            data-fan="${fanModeOption}">
                      ${this._getFanModeText(fanModeOption)}
                    </button>
                  `).join('')}
                </div>
              </div>
              
              <div class="control-section visible">
                <div class="control-label">摆风：</div>
                <div class="swing-buttons">
                  ${swingModes.map(swingModeOption => `
                    <button class="control-button ${swingMode === swingModeOption ? 'active' : ''}" 
                            data-swing="${swingModeOption}">
                      ${this._getSwingModeText(swingModeOption)}
                    </button>
                  `).join('')}
                  
                  ${this._config.swing_buttons ? this._config.swing_buttons.map(button => {
                    const isToggle = button.type === 'toggle';
                    const isActive = isToggle && this._isSwingButtonActive(button);
                    
                    // 检查是否有图标配置
                    const hasIcon = button.icon && button.icon.startsWith('mdi:');
                    const displayText = button.switch_name || button.name || button.switch_entity;
                    
                    if (isToggle) {
                      return `
                        <button class="control-button ${isActive ? 'active' : ''}" 
                                data-swing-toggle="true"
                                data-swing-entity="${button.switch_entity || ''}"
                                data-swing-service="${button.service || ''}"
                                data-swing-data="${JSON.stringify(button.data || {})}">
                          ${hasIcon ? `<ha-icon icon="${button.icon}"></ha-icon>` : displayText}
                        </button>
                      `;
                    } else {
                      return `
                        <button class="control-button" 
                                data-swing-service="${button.service}"
                                data-swing-data="${JSON.stringify(button.data || {})}">
                          ${hasIcon ? `<ha-icon icon="${button.icon}"></ha-icon>` : (button.name || button.service)}
                        </button>
                      `;
                    }
                  }).join('') : ''}
                </div>
              </div>
              
              ${this._config.features ? `
                <div class="control-section visible">
                  <div class="control-label">功能：</div>
                  <div class="feature-buttons">
                    ${this._config.features.map(feature => {
                      const isToggle = feature.type === 'toggle';
                      const isWebpage = feature.type === 'webpage';
                      const isActive = isToggle && this._isFeatureActive(feature, attributes);
                      
                      // 处理网页打开功能
                      if (isWebpage) {
                        // 检查是否有图标配置
                        const hasIcon = feature.icon && feature.icon.startsWith('mdi:');
                        const displayText = feature.name || '网页';
                        const url = feature.url || '';
                        const width = feature.width || 800;
                        const height = feature.height || 600;
                        const left = feature.left || 100;
                        const top = feature.top || 100;
                        
                        return `
                          <button class="feature-button" 
                                  data-url="${url}"
                                  data-width="${width}"
                                  data-height="${height}"
                                  data-left="${left}"
                                  data-top="${top}"
                                  data-webpage="true">
                            ${hasIcon ? `<ha-icon icon="${feature.icon}"></ha-icon>` : displayText}
                          </button>
                        `;
                      }
                      
                      // 处理开关类功能
                      if (isToggle) {
                        // 检查是否有图标配置
                        const hasIcon = feature.icon && feature.icon.startsWith('mdi:');
                        const displayText = feature.switch_name || feature.name || feature.service;
                        
                        return `
                          <button class="feature-button ${isActive ? 'active' : ''}" 
                                  data-service="${feature.service}" 
                                  data-data="${JSON.stringify(feature.data || {})}"
                                  data-toggle="true"
                                  data-toggle-entity="${feature.switch_entity || ''}"
                                  data-toggle-attr="${feature.toggle_attribute || ''}"
                                  data-toggle-value="${feature.toggle_value || ''}">
                            ${hasIcon ? `<ha-icon icon="${feature.icon}"></ha-icon>` : displayText}
                          </button>
                        `;
                      } else {
                        // 普通功能按钮
                        // 检查是否有图标配置
                        const hasIcon = feature.icon && feature.icon.startsWith('mdi:');
                        const displayText = feature.name || feature.service;
                        
                        return `
                          <button class="feature-button" 
                                  data-service="${feature.service}" 
                                  data-data="${JSON.stringify(feature.data || {})}"
                                  data-toggle="false">
                            ${hasIcon ? `<ha-icon icon="${feature.icon}"></ha-icon>` : displayText}
                          </button>
                        `;
                      }
                    }).join('')}
                  </div>
                </div>
              ` : ''}
            ` : `
              <div class="usage-info visible">
                <div class="usage-title">使用情况统计</div>
                <div class="usage-stats">
                  <div class="usage-period">
                    <span class="period-label">今日：</span>
                    <span class="usage-value" id="today-count">0次</span>
                    <span class="usage-duration" id="today-duration">0小时0分钟</span>
                    ${this._config.power_entity ? `<span class="usage-power" id="today-power">0 kWh</span>` : ''}
                  </div>
                  <div class="usage-period">
                    <span class="period-label">本周：</span>
                    <span class="usage-value" id="week-count">0次</span>
                    <span class="usage-duration" id="week-duration">0小时0分钟</span>
                    ${this._config.power_entity ? `<span class="usage-power" id="week-power">0 kWh</span>` : ''}
                  </div>
                  <div class="usage-period">
                    <span class="period-label">近10日：</span>
                    <span class="usage-value" id="ten-days-count">0次</span>
                    <span class="usage-duration" id="ten-days-duration">0小时0分钟</span>
                    ${this._config.power_entity ? `<span class="usage-power" id="ten-days-power">0 kWh</span>` : ''}
                  </div>
                </div>
              </div>
            `}
          </div>
          
          ${mode !== 'off' ? `
            <div class="temperature-control visible">
              <div class="temp-progress"></div>
              <div class="temp-control-display">
                <span class="temp-control-value">${targetTemp}</span>
                <span class="temp-control-unit">℃</span>
              </div>
              <div class="temp-arrow up">↑</div>
              <div class="temp-arrow down">↓</div>
              <div class="temp-scale">
                <span>${attributes.max_temp || 30}</span>
                <span>${Math.round(((attributes.max_temp || 30) + (attributes.min_temp || 16)) / 2)}</span>
                <span>${attributes.min_temp || 16}</span>
              </div>
            </div>
          ` : ''}
        </div>
        
        ${this._config.webpage ? `
          <div class="webpage-section">
            ${this._renderWebpage(this._config.webpage)}
          </div>
        ` : ''}
      </div>
    `;
    
    // 添加事件监听器
    this._attachEventListeners();
    
    // 如果是状态变化，触发动画
    if (isStateChange) {
      this._animateStateChange(state);
    }
    
    // 异步更新使用情况统计
    this._updateUsageStats();
    

  }

  _animateStateChange(newState) {
    if (this._isAnimating) return;
    this._isAnimating = true;
    
    const shadowRoot = this.shadowRoot;
    
    // 添加整体卡片过渡效果
    const card = shadowRoot.querySelector('.pobaby-ac-card');
    if (card) {
      card.style.transition = 'all 0.4s ease-in-out';
      card.style.transform = newState === 'off' ? 'scale(0.98)' : 'scale(1.02)';
      setTimeout(() => {
        card.style.transform = 'scale(1)';
      }, 200);
    }
    
    // 背景颜色渐变
    const background = shadowRoot.querySelector('.ac-background');
    if (background) {
      background.style.transition = 'background 0.6s ease-in-out';
    }
    
    // 图片淡入淡出效果
    const images = shadowRoot.querySelectorAll('.ac-image-container');
    images.forEach(img => {
      img.style.transition = 'opacity 0.5s ease-in-out';
    });
    
    // 温度控制条动画
    const tempControl = shadowRoot.querySelector('.temperature-control');
    if (tempControl) {
      if (newState === 'off') {
        tempControl.style.transition = 'all 0.4s ease-in-out';
        tempControl.style.transform = 'scale(0.8) translateX(20px)';
        tempControl.style.opacity = '0';
      } else {
        tempControl.style.transition = 'all 0.4s ease-in-out 0.2s';
        tempControl.style.transform = 'scale(1) translateX(0)';
        tempControl.style.opacity = '1';
      }
    }
    
    // 控制面板动画
    const controlSections = shadowRoot.querySelectorAll('.control-section');
    controlSections.forEach((section, index) => {
      if (newState === 'off' && index > 0) {
        // 关闭状态时隐藏除模式外的控制面板
        section.style.transition = 'all 0.3s ease-in-out';
        section.style.opacity = '0';
        section.style.maxHeight = '0';
        section.style.margin = '0';
        section.style.transform = 'translateY(-10px)';
      } else if (newState !== 'off' && index > 0) {
        // 开启状态时显示控制面板
        section.style.transition = `all 0.3s ease-in-out ${0.1 + index * 0.1}s`;
        section.style.opacity = '1';
        section.style.maxHeight = '200px';
        section.style.margin = '';
        section.style.transform = 'translateY(0)';
      }
    });
    
    // 使用情况信息动画
    const usageInfo = shadowRoot.querySelector('.usage-info');
    if (usageInfo) {
      if (newState === 'off') {
        usageInfo.style.transition = 'all 0.3s ease-in-out 0.1s';
        usageInfo.style.opacity = '1';
        usageInfo.style.maxHeight = '200px';
        usageInfo.style.transform = 'translateY(0)';
      } else {
        usageInfo.style.transition = 'all 0.3s ease-in-out';
        usageInfo.style.opacity = '0';
        usageInfo.style.maxHeight = '0';
        usageInfo.style.transform = 'translateY(-10px)';
      }
    }
    
    // 重置动画状态
    setTimeout(() => {
      this._isAnimating = false;
    }, 600);
  }

  _getModeText(mode) {
    const modeMap = {
      'off': '关闭',
      'cool': '制冷',
      'heat': '制热',
      'fan_only': '送风',
      'dry': '除湿',
      'auto': '自动'
    };
    return modeMap[mode] || mode;
  }

  _getFanModeText(mode) {
    if (!mode) return '';
    const modeStr = mode.toString().toLowerCase();
    
    // 按照指定的优先级顺序进行匹配
    if (modeStr.includes('auto') || modeStr.includes('自动')) return 'A';
    if (modeStr.includes('mute') || modeStr.includes('静')) return '静';
    if (modeStr.includes('low') || modeStr.includes('低')) return '低';
    if (modeStr.includes('medium') || modeStr.includes('中')) return '中';
    if (modeStr.includes('high') || modeStr.includes('高') || modeStr.includes('强')) return '强';
    if (modeStr.includes('turbo')) return '强';
    
    // 数字模式匹配
    if (modeStr.includes('一') || modeStr.includes('1')) return '1';
    if (modeStr.includes('二') || modeStr.includes('2')) return '2';
    if (modeStr.includes('三') || modeStr.includes('3')) return '3';
    if (modeStr.includes('四') || modeStr.includes('4')) return '4';
    if (modeStr.includes('五') || modeStr.includes('5')) return '5';
    if (modeStr.includes('六') || modeStr.includes('6')) return '6';
    if (modeStr.includes('七') || modeStr.includes('7')) return '7';
    
    // 其他匹配
    if (modeStr.includes('silent')) return '静';
    if (modeStr.includes('稍弱')) return '弱';
    if (modeStr.includes('稍强')) return '强';
    if (modeStr.includes('full') || modeStr.includes('全')) return '全';
    if (modeStr.includes('最大') || modeStr.includes('max')) return 'M';
    
    // 如果都不匹配，返回原始模式字符串
    return mode;
  }

  _getAvailableFanModes(attributes) {
    // 从实体属性中获取可用的风速模式
    const availableModes = attributes.fan_modes || attributes.fan_mode_list || [];
    
    // 如果没有可用的模式，返回默认的几种模式
    if (availableModes.length === 0) {
      return ['auto', 'mute', 'low', 'medium', 'high', 'turbo'];
    }
    
    // 按照 _getFanModeText 的匹配顺序对风速模式进行排序
    const priorityOrder = [
      'auto', 'automatic', '自动',
      'mute', 'silent', '静音', '静',
      'low', '低', '一', '1',
      'medium', '中', '二', '2',
      'high', '高', '强', '三', '3',
      'turbo', '稍强', '四', '4',
      '稍弱', '五', '5',
      'full', '全', '六', '6',
      '最大', 'max', '七', '7'
    ];
    
    // 对可用模式进行排序
    const sortedModes = availableModes.sort((a, b) => {
      const aStr = a.toString().toLowerCase();
      const bStr = b.toString().toLowerCase();
      
      // 找到每个模式在优先级列表中的位置
      const aIndex = priorityOrder.findIndex(pattern => aStr.includes(pattern.toLowerCase()));
      const bIndex = priorityOrder.findIndex(pattern => bStr.includes(pattern.toLowerCase()));
      
      // 如果两个模式都在优先级列表中，按优先级顺序排序
      if (aIndex !== -1 && bIndex !== -1) {
        return aIndex - bIndex;
      }
      
      // 如果只有一个在优先级列表中，优先级列表中的排在前面
      if (aIndex !== -1) return -1;
      if (bIndex !== -1) return 1;
      
      // 都不在优先级列表中，按字母顺序排序
      return aStr.localeCompare(bStr);
    });
    
  // 限制最多8个按钮
  return sortedModes.slice(0, 8);
}

_getSwingModeText(mode) {
  if (!mode) return '';
  const modeStr = mode.toString().toLowerCase();
  
  // 按照指定的优先级顺序进行匹配
  if (modeStr.includes('off')) return '⊘';
  if (modeStr.includes('vertical')) return '↕';
  if (modeStr.includes('horizontal')) return '↔';
  if (modeStr.includes('both')) return '♻';
  if (modeStr.includes('top')) return '⤒';
  if (modeStr.includes('middle1')) return '↑';
  if (modeStr.includes('middle2')) return '↗';
  if (modeStr.includes('middle3')) return '⤑';
  if (modeStr.includes('bottom')) return '↔';
  if (modeStr.includes('swing')) return '↕';
  if (modeStr.includes('auto')) return 'A';
  
  // 如果都不匹配，返回原始模式字符串
  return mode;
}

_getAvailableSwingModes(attributes) {
  // 从实体属性中获取可用的摆风模式
  const availableModes = attributes.swing_modes || attributes.swing_mode_list || [];
  
  // 如果没有可用的模式，返回默认的几种模式
  if (availableModes.length === 0) {
    return ['off', 'vertical', 'horizontal', 'both'];
  }
  
  // 按照 _getSwingModeText 的匹配顺序对摆风模式进行排序
  const priorityOrder = [
    'off',
    'vertical',
    'horizontal', 
    'both',
    'top',
    'middle1',
    'middle2',
    'middle3',
    'bottom',
    'swing',
    'auto'
  ];
  
  // 对可用模式进行排序
  const sortedModes = availableModes.sort((a, b) => {
    const aStr = a.toString().toLowerCase();
    const bStr = b.toString().toLowerCase();
    
    // 找到每个模式在优先级列表中的位置
    const aIndex = priorityOrder.findIndex(pattern => aStr.includes(pattern.toLowerCase()));
    const bIndex = priorityOrder.findIndex(pattern => bStr.includes(pattern.toLowerCase()));
    
    // 如果两个模式都在优先级列表中，按优先级顺序排序
    if (aIndex !== -1 && bIndex !== -1) {
      return aIndex - bIndex;
    }
    
    // 如果只有一个在优先级列表中，优先级列表中的排在前面
    if (aIndex !== -1) return -1;
    if (bIndex !== -1) return 1;
    
    // 都不在优先级列表中，按字母顺序排序
    return aStr.localeCompare(bStr);
  });
  
  // 限制最多7个按钮
  return sortedModes.slice(0, 7);
}

_attachEventListeners() {
    // 模式按钮事件
    const modeButtons = this.shadowRoot.querySelectorAll('[data-mode]');
    modeButtons.forEach(button => {
      button.addEventListener('click', (e) => {
        e.stopPropagation();
        const mode = button.getAttribute('data-mode');
        this._setMode(mode);
      });
    });
    
    // 风速按钮事件
    const fanButtons = this.shadowRoot.querySelectorAll('[data-fan]');
    fanButtons.forEach(button => {
      button.addEventListener('click', (e) => {
        e.stopPropagation();
        const fanMode = button.getAttribute('data-fan');
        this._setFanMode(fanMode);
      });
    });
    
    // 摆风按钮事件
    const swingButtons = this.shadowRoot.querySelectorAll('[data-swing]');
    swingButtons.forEach(button => {
      button.addEventListener('click', (e) => {
        e.stopPropagation();
        const swingMode = button.getAttribute('data-swing');
        this._setSwingMode(swingMode);
      });
    });
    
    // 自定义摆风按钮事件
    const customSwingButtons = this.shadowRoot.querySelectorAll('[data-swing-service]');
    customSwingButtons.forEach(button => {
      button.addEventListener('click', (e) => {
        e.stopPropagation();
        this._callCustomSwingService(button);
      });
    });
    
      // 温度进度条事件
      const tempControl = this.shadowRoot.querySelector('.temperature-control');
      if (tempControl) {
        let isDragging = false;
        let startY = 0;
        let startTemp = 0;
        
        // 上下箭头点击事件
        const tempArrowUp = this.shadowRoot.querySelector('.temp-arrow.up');
        const tempArrowDown = this.shadowRoot.querySelector('.temp-arrow.down');
        
        if (tempArrowUp) {
          tempArrowUp.style.pointerEvents = 'auto';
          tempArrowUp.style.cursor = 'pointer';
          tempArrowUp.addEventListener('click', (e) => {
            e.stopPropagation();
            this._increaseTemp();
          });
        }
        
        if (tempArrowDown) {
          tempArrowDown.style.pointerEvents = 'auto';
          tempArrowDown.style.cursor = 'pointer';
          tempArrowDown.addEventListener('click', (e) => {
            e.stopPropagation();
            this._decreaseTemp();
          });
        }
        
        // 触摸开始事件
        tempControl.addEventListener('touchstart', (e) => {
          e.stopPropagation();
          isDragging = true;
          startY = e.touches[0].clientY;
          startTemp = this._entity.attributes.temperature || 16;
          tempControl.style.transition = 'none';
        });
      
      // 触摸移动事件
      tempControl.addEventListener('touchmove', (e) => {
        if (!isDragging) return;
        e.stopPropagation();
        e.preventDefault();
        
        const currentY = e.touches[0].clientY;
        const deltaY = startY - currentY; // 向上为正（增加温度）
        
        // 获取温度调节参数
        const minTemp = this._entity.attributes.min_temp || 16;
        const maxTemp = this._entity.attributes.max_temp || 30;
        const tempStep = this._entity.attributes.target_temp_step || 1;
        
        // 计算温度变化（根据步长）
        const tempChange = Math.round(deltaY / 10) * tempStep;
        
        let newTemp = startTemp + tempChange;
        newTemp = Math.max(minTemp, Math.min(maxTemp, newTemp)); // 限制在实体定义的温度范围内
        
        if (newTemp !== this._entity.attributes.temperature) {
          this._updateTempDisplay(newTemp);
        }
      });
      
      // 触摸结束事件
      tempControl.addEventListener('touchend', (e) => {
        if (!isDragging) return;
        e.stopPropagation();
        isDragging = false;
        tempControl.style.transition = '';
        
        const finalTemp = this._entity.attributes.temperature || 16;
        this._setTemperature(finalTemp);
      });
      
      // 鼠标事件（桌面端支持）
      tempControl.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        isDragging = true;
        startY = e.clientY;
        startTemp = this._entity.attributes.temperature || 16;
        tempControl.style.transition = 'none';
      });
      
      tempControl.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        e.stopPropagation();
        
        const currentY = e.clientY;
        const deltaY = startY - currentY;
        
        // 获取温度调节参数
        const minTemp = this._entity.attributes.min_temp || 16;
        const maxTemp = this._entity.attributes.max_temp || 30;
        const tempStep = this._entity.attributes.target_temp_step || 1;
        
        // 计算温度变化（根据步长）
        const tempChange = Math.round(deltaY / 10) * tempStep;
        
        let newTemp = startTemp + tempChange;
        newTemp = Math.max(minTemp, Math.min(maxTemp, newTemp)); // 限制在实体定义的温度范围内
        
        if (newTemp !== this._entity.attributes.temperature) {
          this._updateTempDisplay(newTemp);
        }
      });
      
      tempControl.addEventListener('mouseup', (e) => {
        if (!isDragging) return;
        e.stopPropagation();
        isDragging = false;
        tempControl.style.transition = '';
        
        const finalTemp = this._entity.attributes.temperature || 16;
        this._setTemperature(finalTemp);
      });
      
      // 鼠标离开时取消拖动
      tempControl.addEventListener('mouseleave', (e) => {
        if (isDragging) {
          isDragging = false;
          tempControl.style.transition = '';
          const finalTemp = this._entity.attributes.temperature || 16;
          this._setTemperature(finalTemp);
        }
      });
    }
    
        // 功能按钮事件
        const featureButtons = this.shadowRoot.querySelectorAll('[data-service], [data-webpage]');
        featureButtons.forEach(button => {
          button.addEventListener('click', (e) => {
            e.stopPropagation();
            
            // 检查是否是网页打开按钮
            if (button.hasAttribute('data-webpage')) {
              this._openWebpage(button);
            } else {
              this._callFeatureService(button);
            }
          });
        });
        
        // 使用时长显示点击事件
        const usageDisplay = this.shadowRoot.getElementById('usage-display');
        if (usageDisplay) {
          usageDisplay.addEventListener('click', (e) => {
            e.stopPropagation();
            this._toggleUsagePeriod();
          });
        }
      }

  _setMode(mode) {
    this._callService('climate', 'set_hvac_mode', {
      entity_id: this._config.entity,
      hvac_mode: mode
    });
  }

  _setFanMode(fanMode) {
    this._callService('climate', 'set_fan_mode', {
      entity_id: this._config.entity,
      fan_mode: fanMode
    });
  }

  _setSwingMode(swingMode) {
    this._callService('climate', 'set_swing_mode', {
      entity_id: this._config.entity,
      swing_mode: swingMode
    });
  }

  _increaseTemp() {
    const currentTemp = this._entity.attributes.temperature || 16;
    const maxTemp = this._entity.attributes.max_temp || 30;
    const tempStep = this._entity.attributes.target_temp_step || 1;
    const newTemp = Math.min(currentTemp + tempStep, maxTemp);
    this._setTemperature(newTemp);
  }

  _decreaseTemp() {
    const currentTemp = this._entity.attributes.temperature || 16;
    const minTemp = this._entity.attributes.min_temp || 16;
    const tempStep = this._entity.attributes.target_temp_step || 1;
    const newTemp = Math.max(currentTemp - tempStep, minTemp);
    this._setTemperature(newTemp);
  }

  _updateTempDisplay(newTemp) {
    // 更新显示的温度
    const tempValue = this.shadowRoot.querySelector('.temp-control-value');
    if (tempValue) {
      tempValue.textContent = newTemp;
    }
    
    // 更新进度条高度（使用动态温度范围）
    const tempProgress = this.shadowRoot.querySelector('.temp-progress');
    if (tempProgress) {
      const minTemp = this._entity.attributes.min_temp || 16;
      const maxTemp = this._entity.attributes.max_temp || 30;
      const progressHeight = ((newTemp - minTemp) / (maxTemp - minTemp)) * 100;
      tempProgress.style.height = progressHeight + '%';
    }
    
    // 临时更新实体温度（不调用服务）
    if (this._entity) {
      this._entity.attributes.temperature = newTemp;
    }
  }

  _setTemperature(temp) {
    this._callService('climate', 'set_temperature', {
      entity_id: this._config.entity,
      temperature: temp
    });
  }

  _isFeatureActive(feature, attributes) {
    if (feature.type !== 'toggle') return false;
    
    const toggleEntity = feature.switch_entity;
    const toggleAttr = feature.toggle_attribute;
    const toggleValue = feature.toggle_value;
    
    // 如果有指定开关实体，从该实体获取状态
    if (toggleEntity && this._hass) {
      const switchEntity = this._hass.states[toggleEntity];
      if (switchEntity) {
        // 如果指定了属性，检查属性值
        if (toggleAttr && toggleValue) {
          return switchEntity.attributes[toggleAttr] === toggleValue;
        }
        // 否则检查实体状态
        return switchEntity.state === 'on' || switchEntity.state === toggleValue;
      }
    }
    
    // 如果没有指定开关实体，检查当前空调实体的属性
    if (!toggleAttr || !toggleValue) return false;
    
    // 检查属性值是否匹配
    const currentValue = attributes[toggleAttr];
    return currentValue === toggleValue;
  }

  _isSwingButtonActive(button) {
    if (button.type !== 'toggle') return false;
    
    const toggleEntity = button.switch_entity;
    const toggleAttr = button.toggle_attribute;
    const toggleValue = button.toggle_value;
    
    // 如果有指定开关实体，从该实体获取状态
    if (toggleEntity && this._hass) {
      const switchEntity = this._hass.states[toggleEntity];
      if (switchEntity) {
        // 如果指定了属性，检查属性值
        if (toggleAttr && toggleValue) {
          return switchEntity.attributes[toggleAttr] === toggleValue;
        }
        // 否则检查实体状态
        return switchEntity.state === 'on' || switchEntity.state === toggleValue;
      }
    }
    
    // 如果没有指定开关实体，检查当前空调实体的属性
    if (!toggleAttr || !toggleValue) return false;
    
    // 检查属性值是否匹配
    const currentValue = this._entity.attributes[toggleAttr];
    return currentValue === toggleValue;
  }

  _callFeatureService(button) {
    const service = button.getAttribute('data-service');
    const data = JSON.parse(button.getAttribute('data-data') || '{}');
    const isToggle = button.getAttribute('data-toggle') === 'true';
    const toggleEntity = button.getAttribute('data-toggle-entity');
    
    // 如果是开关类功能，直接切换开关状态
    if (isToggle && toggleEntity && this._hass) {
      const switchEntity = this._hass.states[toggleEntity];
      if (switchEntity) {
        const newState = switchEntity.state === 'on' ? 'off' : 'on';
        this._callService('homeassistant', 'turn_' + newState, {
          entity_id: toggleEntity
        });
        return;
      }
    }
    
    // 普通功能调用服务
    const serviceData = {
      entity_id: this._config.entity,
      ...data
    };
    
    // 根据服务名称调用相应的服务
    if (service.startsWith('climate.')) {
      const climateService = service.replace('climate.', '');
      this._callService('climate', climateService, serviceData);
    } else {
      // 默认调用climate域的服务
      this._callService('climate', service, serviceData);
    }
  }

  _callCustomSwingService(button) {
    const service = button.getAttribute('data-swing-service');
    const data = JSON.parse(button.getAttribute('data-swing-data') || '{}');
    const isToggle = button.getAttribute('data-swing-toggle') === 'true';
    const toggleEntity = button.getAttribute('data-swing-entity');
    
    // 如果是开关类功能，直接切换开关状态
    if (isToggle && toggleEntity && this._hass) {
      const switchEntity = this._hass.states[toggleEntity];
      if (switchEntity) {
        const newState = switchEntity.state === 'on' ? 'off' : 'on';
        this._callService('homeassistant', 'turn_' + newState, {
          entity_id: toggleEntity
        });
        return;
      }
    }
    
    // 普通功能调用服务
    const serviceData = {
      entity_id: this._config.entity,
      ...data
    };
    
    // 根据服务名称调用相应的服务
    if (service.startsWith('climate.')) {
      const climateService = service.replace('climate.', '');
      this._callService('climate', climateService, serviceData);
    } else {
      // 默认调用climate域的服务
      this._callService('climate', service, serviceData);
    }
  }

  _callService(domain, service, data) {
    if (this._hass) {
      this._hass.callService(domain, service, data);
    }
  }

  _renderWebpage(feature) {
    if (!feature.url) {
      console.error('未指定网页URL');
      return '';
    }
    
    const width = feature.width || '100%';
    const height = feature.height || '300px';
    const zoom = feature.zoom || 1; // 默认缩放比例为1（100%）
    const frameStyle = feature.frame_style || 'border: none; border-radius: 0; box-shadow: none;';
    
    return `
      <div class="webpage-container" style="transform: scale(${zoom}); transform-origin: top left;">
        <iframe 
          src="${feature.url}" 
          width="${width}" 
          height="${height}" 
          style="${frameStyle}"
          frameborder="0"
          allowfullscreen>
        </iframe>
      </div>
    `;
  }

  _openWebpage(button) {
    const url = button.getAttribute('data-url');
    const width = button.getAttribute('data-width') || '100%';
    const height = button.getAttribute('data-height') || '300px';
    
    if (!url) {
      console.error('未指定网页URL');
      return;
    }
    
    // 检查URL是否有效
    try {
      new URL(url);
    } catch (e) {
      console.error('无效的URL:', url);
      return;
    }
    
    // 在卡片中创建网页容器
    const shadowRoot = this.shadowRoot;
    
    // 先移除可能已存在的网页容器
    const existingContainer = shadowRoot.querySelector('.webpage-overlay');
    if (existingContainer) {
      existingContainer.remove();
      return; // 如果已经显示，点击则关闭
    }
    
    // 创建遮罩层
    const overlay = document.createElement('div');
    overlay.className = 'webpage-overlay';
    overlay.innerHTML = `
      <style>
        .webpage-overlay {
          position: fixed;
          top: 0;
          left: 0;
          width: 100vw;
          height: 100vh;
          background: rgba(0, 0, 0, 0.8);
          z-index: 9999;
          display: flex;
          align-items: center;
          justify-content: center;
          backdrop-filter: blur(5px);
        }
        
        .webpage-container {
          position: relative;
          width: ${width};
          height: ${height};
          max-width: 90vw;
          max-height: 90vh;
          background: white;
          border-radius: 12px;
          overflow: hidden;
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
        }
        
        .webpage-iframe {
          width: 100%;
          height: 100%;
          border: none;
          border-radius: 12px;
        }
        
        .webpage-close {
          position: absolute;
          top: 10px;
          right: 10px;
          width: 32px;
          height: 32px;
          background: rgba(0, 0, 0, 0.7);
          color: white;
          border: none;
          border-radius: 50%;
          cursor: pointer;
          font-size: 18px;
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 10;
          transition: all 0.3s ease;
        }
        
        .webpage-close:hover {
          background: rgba(0, 0, 0, 0.9);
          transform: scale(1.1);
        }
      </style>
      <div class="webpage-container">
        <button class="webpage-close" title="关闭">×</button>
        <iframe class="webpage-iframe" src="${url}" frameborder="0" allowfullscreen></iframe>
      </div>
    `;
    
    // 添加关闭事件
    const closeButton = overlay.querySelector('.webpage-close');
    closeButton.addEventListener('click', () => {
      overlay.remove();
    });
    
    // 点击遮罩层关闭
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        overlay.remove();
      }
    });
    
    // 添加到页面
    document.body.appendChild(overlay);
    
    // 阻止事件冒泡
    overlay.querySelector('.webpage-container').addEventListener('click', (e) => {
      e.stopPropagation();
    });
  }

  async _getTodayUsageCount() {
    // 获取今日开启次数（非off到off为一次）
    if (!this._hass || !this._config.entity) return '0';
    
    try {
      // 使用Home Assistant的历史记录API
      const endTime = new Date();
      const startTime = new Date();
      startTime.setHours(0, 0, 0, 0); // 今天开始时间
      
      const history = await this._hass.callApi('GET', `history/period/${startTime.toISOString()}?filter_entity_id=${this._config.entity}&end_time=${endTime.toISOString()}`);
      
      if (!history || !history[0]) return '0';
      
      const todayEntries = history[0];
      let count = 0;
      
      // 遍历历史记录，统计从非off状态变为off状态的次数
      for (let i = 1; i < todayEntries.length; i++) {
        const prevEntry = todayEntries[i - 1];
        const currentEntry = todayEntries[i];
        
        // 如果前一个状态不是off，当前状态是off，则算作一次使用
        if (prevEntry.state !== 'off' && currentEntry.state === 'off') {
          count++;
        }
      }
      
      // 如果当前状态是off，且最后一个状态变化是从非off到off，也计入
      if (this._entity.state === 'off' && todayEntries.length > 0) {
        const lastEntry = todayEntries[todayEntries.length - 1];
        
        if (lastEntry.state === 'off' && todayEntries.length > 1) {
          const prevEntry = todayEntries[todayEntries.length - 2];
          
          if (prevEntry.state !== 'off') {
            // 确保还没有被计入
            if (count === 0 || (todayEntries.length > 2 && todayEntries[todayEntries.length - 3].state !== 'off')) {
              count++;
            }
          }
        }
      }
      
      return count.toString();
    } catch (error) {
      console.warn('获取使用次数失败:', error);
      return '0';
    }
  }

  _formatDuration(minutes) {
    // 格式化时长为"xx小时xx分钟"格式
    if (minutes < 60) {
      return `${minutes}分钟`;
    } else {
      const hours = Math.floor(minutes / 60);
      const mins = minutes % 60;
      return mins > 0 ? `${hours}小时${mins}分钟` : `${hours}小时`;
    }
  }

  async _getUsageStats(startTime, endTime) {
    // 获取指定时间范围内的使用统计
    if (!this._hass || !this._config.entity) {
      return { count: 0, duration: 0 };
    }
    
    try {
      const history = await this._hass.callApi('GET', `history/period/${startTime.toISOString()}?filter_entity_id=${this._config.entity}&end_time=${endTime.toISOString()}`);
      
      if (!history || !history[0]) {
        return { count: 0, duration: 0 };
      }
      
      const entries = history[0];
      let count = 0;
      let totalDuration = 0;
      let sessionStartTime = null;
      
      // 遍历历史记录，统计使用次数和时长
      for (let i = 1; i < entries.length; i++) {
        const prevEntry = entries[i - 1];
        const currentEntry = entries[i];
        
        // 统计使用次数（从非off到off）
        if (prevEntry.state !== 'off' && currentEntry.state === 'off') {
          count++;
        }
        
        // 计算使用时长
        if (prevEntry.state !== 'off' && !sessionStartTime) {
          sessionStartTime = new Date(prevEntry.last_changed);
        }
        
        if (currentEntry.state === 'off' && sessionStartTime) {
          const endTime = new Date(currentEntry.last_changed);
          totalDuration += Math.round((endTime - sessionStartTime) / 60000);
          sessionStartTime = null;
        }
      }
      
      // 处理当前仍在运行的情况
      if (sessionStartTime && this._entity.state !== 'off') {
        const currentTime = new Date();
        totalDuration += Math.round((currentTime - sessionStartTime) / 60000);
      }
      
      return { count, duration: totalDuration };
    } catch (error) {
      console.warn('获取使用统计失败:', error);
      return { count: 0, duration: 0 };
    }
  }

  async _getTodayUsageCount() {
    const endTime = new Date();
    const startTime = new Date();
    startTime.setHours(0, 0, 0, 0);
    const stats = await this._getUsageStats(startTime, endTime);
    return stats.count.toString();
  }

  async _getTodayUsageDuration() {
    const endTime = new Date();
    const startTime = new Date();
    startTime.setHours(0, 0, 0, 0);
    const stats = await this._getUsageStats(startTime, endTime);
    return this._formatDuration(stats.duration);
  }

  async _getWeekUsageCount() {
    const endTime = new Date();
    const startTime = new Date();
    startTime.setDate(endTime.getDate() - endTime.getDay()); // 本周第一天（周日）
    startTime.setHours(0, 0, 0, 0);
    const stats = await this._getUsageStats(startTime, endTime);
    return stats.count.toString();
  }

  async _getWeekUsageDuration() {
    const endTime = new Date();
    const startTime = new Date();
    startTime.setDate(endTime.getDate() - endTime.getDay()); // 本周第一天（周日）
    startTime.setHours(0, 0, 0, 0);
    const stats = await this._getUsageStats(startTime, endTime);
    return this._formatDuration(stats.duration);
  }

  async _getTenDaysUsageCount() {
    const endTime = new Date();
    const startTime = new Date();
    startTime.setDate(endTime.getDate() - 9); // 近10天
    startTime.setHours(0, 0, 0, 0);
    const stats = await this._getUsageStats(startTime, endTime);
    return stats.count.toString();
  }

  async _getTenDaysUsageDuration() {
    const endTime = new Date();
    const startTime = new Date();
    startTime.setDate(endTime.getDate() - 9); // 近10天
    startTime.setHours(0, 0, 0, 0);
    const stats = await this._getUsageStats(startTime, endTime);
    return this._formatDuration(stats.duration);
  }

  async _getTodayUsageHours() {
    // 获取今日使用时长（小时，带一位小数）
    const endTime = new Date();
    const startTime = new Date();
    startTime.setHours(0, 0, 0, 0);
    const stats = await this._getUsageStats(startTime, endTime);
    const hours = (stats.duration / 60).toFixed(1); // 分钟转小时，保留一位小数
    return hours;
  }

  async _getWeekUsageHours() {
    // 获取本周使用时长（小时，带一位小数）
    const endTime = new Date();
    const startTime = new Date();
    startTime.setDate(endTime.getDate() - endTime.getDay()); // 本周第一天（周日）
    startTime.setHours(0, 0, 0, 0);
    const stats = await this._getUsageStats(startTime, endTime);
    const hours = (stats.duration / 60).toFixed(1);
    return hours;
  }

  async _getTenDaysUsageHours() {
    // 获取近10日使用时长（小时，带一位小数）
    const endTime = new Date();
    const startTime = new Date();
    startTime.setDate(endTime.getDate() - 9); // 近10天
    startTime.setHours(0, 0, 0, 0);
    const stats = await this._getUsageStats(startTime, endTime);
    const hours = (stats.duration / 60).toFixed(1);
    return hours;
  }

  _toggleUsagePeriod() {
    // 切换时间维度
    const periods = ['today', 'week', 'tendays'];
    const currentIndex = periods.indexOf(this._currentPeriod);
    const nextIndex = (currentIndex + 1) % periods.length;
    this._currentPeriod = periods[nextIndex];
    
    // 更新显示
    this._updateUsageDisplay();
  }

  _getPeriodLabel(period) {
    // 获取时间维度标签
    const labels = {
      'today': '今日',
      'week': '本周',
      'tendays': '近10日'
    };
    return labels[period] || '今日';
  }

  async _updateUsageDisplay() {
    // 更新使用时长显示
    const usageDisplay = this.shadowRoot.getElementById('usage-display');
    if (!usageDisplay) return; // 如果usage-display元素不存在，直接返回
    
    try {
      let hours = '0.0';
      
      switch (this._currentPeriod) {
        case 'today':
          hours = await this._getTodayUsageHours();
          break;
        case 'week':
          hours = await this._getWeekUsageHours();
          break;
        case 'tendays':
          hours = await this._getTenDaysUsageHours();
          break;
      }
      
      const periodLabel = this._getPeriodLabel(this._currentPeriod);
      const periodLabelElement = this.shadowRoot.getElementById('usage-period-label');
      const hoursElement = this.shadowRoot.getElementById('usage-hours');
      
      if (periodLabelElement) periodLabelElement.textContent = periodLabel;
      if (hoursElement) hoursElement.textContent = hours + '小时';
      
    } catch (error) {
      console.warn('更新使用时长显示失败:', error);
      
      // 出错时显示默认值
      const periodLabel = this._getPeriodLabel(this._currentPeriod);
      const periodLabelElement = this.shadowRoot.getElementById('usage-period-label');
      const hoursElement = this.shadowRoot.getElementById('usage-hours');
      
      if (periodLabelElement) periodLabelElement.textContent = periodLabel;
      if (hoursElement) hoursElement.textContent = '0.0小时';
    }
  }

  async _updateUsageStats() {
    // 只有在关闭状态时才显示使用情况统计
    if (this._entity && this._entity.state === 'off') {
      try {
        // 并行获取所有统计信息
        const promises = [
          this._getTodayUsageCount(),
          this._getTodayUsageDuration(),
          this._getWeekUsageCount(),
          this._getWeekUsageDuration(),
          this._getTenDaysUsageCount(),
          this._getTenDaysUsageDuration()
        ];
        
        // 如果配置了用电量实体，添加用电量统计
        if (this._config.power_entity) {
          promises.push(
            this._getTodayPowerUsage(),
            this._getWeekPowerUsage(),
            this._getTenDaysPowerUsage()
          );
        }
        
        const results = await Promise.all(promises);
        
        const [todayCount, todayDuration, weekCount, weekDuration, tenDaysCount, tenDaysDuration] = results;
        
        // 更新今日统计
        const todayCountElement = this.shadowRoot.getElementById('today-count');
        const todayDurationElement = this.shadowRoot.getElementById('today-duration');
        if (todayCountElement) todayCountElement.textContent = todayCount + '次';
        if (todayDurationElement) todayDurationElement.textContent = todayDuration;
        
        // 更新本周统计
        const weekCountElement = this.shadowRoot.getElementById('week-count');
        const weekDurationElement = this.shadowRoot.getElementById('week-duration');
        if (weekCountElement) weekCountElement.textContent = weekCount + '次';
        if (weekDurationElement) weekDurationElement.textContent = weekDuration;
        
        // 更新近10日统计
        const tenDaysCountElement = this.shadowRoot.getElementById('ten-days-count');
        const tenDaysDurationElement = this.shadowRoot.getElementById('ten-days-duration');
        if (tenDaysCountElement) tenDaysCountElement.textContent = tenDaysCount + '次';
        if (tenDaysDurationElement) tenDaysDurationElement.textContent = tenDaysDuration;
        
        // 如果配置了用电量实体，更新用电量统计
        if (this._config.power_entity) {
          const [todayPower, weekPower, tenDaysPower] = results.slice(6);
          
          const todayPowerElement = this.shadowRoot.getElementById('today-power');
          const weekPowerElement = this.shadowRoot.getElementById('week-power');
          const tenDaysPowerElement = this.shadowRoot.getElementById('ten-days-power');
          
          if (todayPowerElement) todayPowerElement.textContent = todayPower + ' kWh';
          if (weekPowerElement) weekPowerElement.textContent = weekPower + ' kWh';
          if (tenDaysPowerElement) tenDaysPowerElement.textContent = tenDaysPower + ' kWh';
        }
        
        // 更新空调名称后面的使用时长显示
        this._updateUsageDisplay();
        
      } catch (error) {
        console.warn('更新使用情况统计失败:', error);
      }
    } else {
      // 如果空调开启状态，显示0
      this._updateUsageDisplay();
    }
  }

  async _getTodayPowerUsage() {
    // 获取今日用电量：当前值减去今日00:00时的值
    if (!this._config.power_entity || !this._hass) return '0.0';
    
    try {
      const endTime = new Date();
      const startTime = new Date();
      startTime.setHours(0, 0, 0, 0);
      
      // 使用历史记录API获取用电量数据
      const history = await this._hass.callApi('GET', `history/period/${startTime.toISOString()}?filter_entity_id=${this._config.power_entity}&end_time=${endTime.toISOString()}`);
      
      if (!history || !history[0]) return '0.0';
      
      const entries = history[0];
      if (entries.length === 0) return '0.0';
      
      // 获取当前值
      const currentValue = this._powerEntity ? parseFloat(this._powerEntity.state) || 0 : 0;
      
      // 获取今日00:00时的值（第一条记录）
      const firstEntry = entries[0];
      const startValue = parseFloat(firstEntry.state) || 0;
      
      // 计算今日用电量增量
      const todayPower = currentValue - startValue;
      
      return todayPower > 0 ? todayPower.toFixed(1) : '0.0';
    } catch (error) {
      console.warn('获取今日用电量失败:', error);
      return '0.0';
    }
  }

  async _getWeekPowerUsage() {
    // 获取本周用电量：当前值减去本周第一天00:00时的值
    if (!this._config.power_entity || !this._hass) return '0.0';
    
    try {
      const endTime = new Date();
      const startTime = new Date();
      startTime.setDate(endTime.getDate() - endTime.getDay()); // 本周第一天（周日）
      startTime.setHours(0, 0, 0, 0);
      
      const history = await this._hass.callApi('GET', `history/period/${startTime.toISOString()}?filter_entity_id=${this._config.power_entity}&end_time=${endTime.toISOString()}`);
      
      if (!history || !history[0]) return '0.0';
      
      const entries = history[0];
      if (entries.length === 0) return '0.0';
      
      // 获取当前值
      const currentValue = this._powerEntity ? parseFloat(this._powerEntity.state) || 0 : 0;
      
      // 获取本周第一天00:00时的值（第一条记录）
      const firstEntry = entries[0];
      const startValue = parseFloat(firstEntry.state) || 0;
      
      // 计算本周用电量增量
      const weekPower = currentValue - startValue;
      
      return weekPower > 0 ? weekPower.toFixed(1) : '0.0';
    } catch (error) {
      console.warn('获取本周用电量失败:', error);
      return '0.0';
    }
  }

  async _getTenDaysPowerUsage() {
    // 获取近10日用电量：当前值减去10天前00:00时的值
    if (!this._config.power_entity || !this._hass) return '0.0';
    
    try {
      const endTime = new Date();
      const startTime = new Date();
      startTime.setDate(endTime.getDate() - 9); // 近10天
      startTime.setHours(0, 0, 0, 0);
      
      const history = await this._hass.callApi('GET', `history/period/${startTime.toISOString()}?filter_entity_id=${this._config.power_entity}&end_time=${endTime.toISOString()}`);
      
      if (!history || !history[0]) return '0.0';
      
      const entries = history[0];
      if (entries.length === 0) return '0.0';
      
      // 获取当前值
      const currentValue = this._powerEntity ? parseFloat(this._powerEntity.state) || 0 : 0;
      
      // 获取10天前00:00时的值（第一条记录）
      const firstEntry = entries[0];
      const startValue = parseFloat(firstEntry.state) || 0;
      
      // 计算近10日用电量增量
      const tenDaysPower = currentValue - startValue;
      
      return tenDaysPower > 0 ? tenDaysPower.toFixed(1) : '0.0';
    } catch (error) {
      console.warn('获取近10日用电量失败:', error);
      return '0.0';
    }
  }



  getCardSize() {
    return 4;
  }
}

customElements.define('pobaby-air-conditioner-card', PobabyAirConditionerCard);

// 注册卡片类型
window.customCards = window.customCards || [];
window.customCards.push({
  type: 'pobaby-air-conditioner-card',
  name: 'Pobaby空调卡片',
  description: '一个参照空调.yaml布局的空调控制卡片',
  preview: true
});