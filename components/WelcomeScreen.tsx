import React from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import DirectorySelector from './FileUpload';

interface WelcomeScreenProps {
  onDirectorySelect: (files: FileList | null) => void;
  error: string | null;
  isLoading: boolean;
}

const sampleData = [
  { step: 500, loss: 1.25, lr: 5e-5 },
  { step: 1000, loss: 0.98, lr: 4.5e-5 },
  { step: 1500, loss: 0.82, lr: 4e-5 },
  { step: 2000, loss: 0.71, lr: 3.5e-5 },
  { step: 2500, loss: 0.65, lr: 3e-5 },
  { step: 3000, loss: 0.61, lr: 2.5e-5 },
];

// Define constant objects for recharts props to prevent re-renders
const sampleChartMargin = { top: 5, right: 20, left: 0, bottom: 5 };
const sampleTooltipStyle = {
  backgroundColor: 'rgba(30, 41, 59, 0.9)',
  borderColor: '#475569',
};

const WelcomeScreen: React.FC<WelcomeScreenProps> = (props) => {
  return (
    <div className="w-full max-w-5xl mx-auto text-center animate-fadeIn">
      <div className="bg-slate-800 rounded-lg p-6 sm:p-8 mb-8">
        <h2 className="text-2xl sm:text-3xl font-bold text-slate-100 mb-4">Visualize Your Model's Progress</h2>
        <p className="text-slate-400 max-w-3xl mx-auto mb-6">
          Get started by selecting your training directory. The visualizer will automatically find all `trainer_state.json` files in your checkpoint folders and generate interactive charts for metrics like loss and learning rate.
        </p>
        <p className="text-slate-400 max-w-3xl mx-auto mb-8">Here's a preview of what you'll see:</p>
        <div className="w-full h-64 sm:h-80 opacity-75 pointer-events-none">
          <ResponsiveContainer>
            <LineChart data={sampleData} margin={sampleChartMargin}>
              <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
              <XAxis dataKey="step" stroke="#9ca3af" tick={{ fill: '#9ca3af' }} />
              <YAxis yAxisId="left" stroke="#8884d8" tick={{ fill: '#8884d8' }} tickFormatter={(tick) => tick.toFixed(2)} />
              <YAxis yAxisId="right" orientation="right" stroke="#82ca9d" tick={{ fill: '#82ca9d' }} tickFormatter={(tick) => tick.toExponential(0)} />
              <Tooltip
                contentStyle={sampleTooltipStyle}
                labelStyle={{ color: '#cbd5e1' }}
              />
              <Line yAxisId="left" name="Loss" type="monotone" dataKey="loss" stroke="#8884d8" strokeWidth={2} dot={false} />
              <Line yAxisId="right" name="Learning Rate" type="monotone" dataKey="lr" stroke="#82ca9d" strokeWidth={2} dot={false} strokeDasharray="5 5" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
      <DirectorySelector {...props} />
    </div>
  );
};

export default WelcomeScreen;