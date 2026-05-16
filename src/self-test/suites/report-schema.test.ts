import Ajv from 'ajv';
import { UIHealthReport } from '../../types/report';
import { ClickEffectReport } from '../../types/click-effect';

describe('ReportSchema', () => {
  const ajv = new Ajv();

  const clickEffectReportSchema = {
    type: 'object',
    required: ['click_id', 'timestamp', 'selector', 'aggregate_status'],
    properties: {
      click_id: { type: 'string' },
      timestamp: { type: 'number' },
      selector: { type: 'string' },
      intent: { type: 'string' },
      pre_click_validation: { type: 'object' },
      response_detection: { type: 'object' },
      error_detection: { type: 'object' },
      expectation_check: { type: 'object' },
      side_effect_analysis: { type: 'object' },
      aggregate_status: {
        type: 'string',
        enum: [
          'EXPECTED_CHANGE',
          'UNEXPECTED_CHANGE',
          'NO_RESPONSE',
          'ERROR',
          'DEGRADED_OBSERVATION',
        ],
      },
      ai_assisted: { type: 'boolean' },
      degradation_level: { type: 'number' },
    },
  };

  const uiHealthReportSchema = {
    type: 'object',
    required: ['run_id', 'timestamp', 'status', 'health_score'],
    properties: {
      run_id: { type: 'string' },
      timestamp: { type: 'number' },
      status: { type: 'string', enum: ['OK', 'WARNING', 'ERROR'] },
      health_score: { type: 'number' },
      environment: { type: 'object' },
      defects: { type: 'array' },
      actions: { type: 'array' },
      metrics: { type: 'object' },
      telemetry: { type: 'object' },
      degradation_level: { type: 'number' },
    },
  };

  describe('click_effect_report.json schema compliance', () => {
    it('should validate a complete click effect report', () => {
      const validReport: ClickEffectReport = {
        click_id: 'click-001',
        timestamp: Date.now(),
        selector: '[data-testid="btn"]',
        aggregate_status: 'EXPECTED_CHANGE',
      };
      const validate = ajv.compile(clickEffectReportSchema);
      expect(validate(validReport)).toBe(true);
    });

    it('should validate a click effect report with all optional fields', () => {
      const fullReport: ClickEffectReport = {
        click_id: 'click-002',
        timestamp: Date.now(),
        selector: '[role="button"]',
        intent: 'Submit form',
        aggregate_status: 'UNEXPECTED_CHANGE',
        ai_assisted: true,
        degradation_level: 1,
      };
      const validate = ajv.compile(clickEffectReportSchema);
      expect(validate(fullReport)).toBe(true);
    });

    it('should reject a report missing required fields', () => {
      const incompleteReport = {
        click_id: 'click-003',
        timestamp: Date.now(),
      };
      const validate = ajv.compile(clickEffectReportSchema);
      expect(validate(incompleteReport)).toBe(false);
    });

    it('should reject invalid aggregate_status', () => {
      const invalidReport = {
        click_id: 'click-004',
        timestamp: Date.now(),
        selector: '.btn',
        aggregate_status: 'INVALID_STATUS',
      };
      const validate = ajv.compile(clickEffectReportSchema);
      expect(validate(invalidReport)).toBe(false);
    });
  });

  describe('ui_health_report.json schema compliance', () => {
    it('should validate a complete UI health report', () => {
      const validReport: UIHealthReport = {
        run_id: 'run-001',
        timestamp: Date.now(),
        status: 'OK',
        health_score: 95,
      };
      const validate = ajv.compile(uiHealthReportSchema);
      expect(validate(validReport)).toBe(true);
    });

    it('should validate a UI health report with all optional fields', () => {
      const fullReport: UIHealthReport = {
        run_id: 'run-002',
        timestamp: Date.now(),
        status: 'WARNING',
        health_score: 72,
        environment: {
          name: 'staging',
          base_url: 'https://staging.example.com',
          browser: 'chromium',
          viewport: '1280x720',
        },
        defects: [],
        actions: [],
        metrics: { FCP: 1.2, LCP: 2.5 },
        telemetry: { memory_peak_mb: 256 },
        degradation_level: 1,
      };
      const validate = ajv.compile(uiHealthReportSchema);
      expect(validate(fullReport)).toBe(true);
    });

    it('should reject a report missing required fields', () => {
      const incompleteReport = {
        run_id: 'run-003',
        timestamp: Date.now(),
      };
      const validate = ajv.compile(uiHealthReportSchema);
      expect(validate(incompleteReport)).toBe(false);
    });

    it('should reject invalid status', () => {
      const invalidReport = {
        run_id: 'run-004',
        timestamp: Date.now(),
        status: 'INVALID',
        health_score: 90,
      };
      const validate = ajv.compile(uiHealthReportSchema);
      expect(validate(invalidReport)).toBe(false);
    });
  });
});
