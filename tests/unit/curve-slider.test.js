import { CommonModule } from '../../static/js/modules/common.js';

describe('curve magnitude slider setup', () => {
    let common;
    const mount = () => {
        document.body.innerHTML = '<input id="curveMagnitudeSlider" type="range" min="0" max="4" step="0.1" value="1"><span id="curveMagnitudeValue"></span>';
        return document.getElementById('curveMagnitudeSlider');
    };
    beforeEach(() => {
        common = new CommonModule({ cy: {} });
        jest.spyOn(common, 'forceApplyCurveStyles').mockImplementation(() => {});
    });
    afterEach(() => { document.body.innerHTML = ''; });
    test('repeated setup initializes the label without restyling the graph', () => {
        const slider = mount();
        slider.value = '0';
        common.addCurveMagnitudeSliderHandler();
        common.addCurveMagnitudeSliderHandler();
        expect(document.getElementById('curveMagnitudeValue').textContent).toBe('Flat');
        expect(common.forceApplyCurveStyles).not.toHaveBeenCalled();
        slider.value = '2';
        slider.dispatchEvent(new Event('input'));
        expect(document.getElementById('curveMagnitudeValue').textContent).toBe('2.0x');
        expect(common.forceApplyCurveStyles).toHaveBeenCalledTimes(1);
        slider.dispatchEvent(new Event('change'));
        expect(common.forceApplyCurveStyles).toHaveBeenCalledTimes(2);
    });
    test('replacing the control removes its old listeners', () => {
        const oldSlider = mount();
        common.addCurveMagnitudeSliderHandler();
        const newSlider = mount();
        common.addCurveMagnitudeSliderHandler();
        oldSlider.dispatchEvent(new Event('input'));
        expect(common.forceApplyCurveStyles).not.toHaveBeenCalled();
        newSlider.dispatchEvent(new Event('change'));
        expect(common.forceApplyCurveStyles).toHaveBeenCalledTimes(1);
    });
});
