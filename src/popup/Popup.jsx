import React, { useState, useEffect } from 'react';
import { Button, Card, Spin, Typography, Alert, Space, Select, message } from 'antd';
import { SettingOutlined, ExportOutlined } from '@ant-design/icons';
import './Popup.css';

const { Paragraph } = Typography;
const { OptGroup, Option } = Select;

// Helper to create a unique identifier for a model
const createModelId = (endpointName, modelName) => `${endpointName}::${modelName}`;

function Popup() {
  const [loading, setLoading] = useState(false);
  const [isGptLoading, setIsGptLoading] = useState(false);
  const [error, setError] = useState(null);
  const [summary, setSummary] = useState('');
  const [endpoints, setEndpoints] = useState([]);
  const [activeModelId, setActiveModelId] = useState(null);

  useEffect(() => {
    const loadSettings = () => {
      chrome.storage.sync.get(['apiEndpoints', 'activeModelId'], (data) => {
        const loadedEndpoints = data.apiEndpoints || [];
        setEndpoints(loadedEndpoints);

        if (loadedEndpoints.length > 0) {
          const allModelIds = loadedEndpoints.flatMap(e => e.models.map(m => createModelId(e.endpointName, m.name)));
          if (data.activeModelId && allModelIds.includes(data.activeModelId)) {
            setActiveModelId(data.activeModelId);
          } else {
            // Default to the very first model of the first endpoint
            const firstEndpoint = loadedEndpoints[0];
            const firstModel = firstEndpoint.models[0];
            const newActiveId = createModelId(firstEndpoint.endpointName, firstModel.name);
            setActiveModelId(newActiveId);
            chrome.storage.sync.set({ activeModelId: newActiveId });
          }
        }
      });
    };
    loadSettings();
    chrome.storage.onChanged.addListener(loadSettings);
    return () => chrome.storage.onChanged.removeListener(loadSettings);
  }, []);

  const getContentFromPage = (callback) => {
    const listener = (request) => {
      if (request.action === 'processContent') {
        chrome.runtime.onMessage.removeListener(listener);
        if (request.content) {
          callback(request.content);
        } else {
          setError('未能从页面提取到有效内容。');
          setLoading(false);
          setIsGptLoading(false);
        }
      }
    };
    chrome.runtime.onMessage.addListener(listener);

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      chrome.scripting.executeScript(
        { target: { tabId: tabs[0].id }, files: ['content.js'] },
        () => {
          if (chrome.runtime.lastError) {
            setError(`注入脚本失败: ${chrome.runtime.lastError.message}`);
            setLoading(false);
            setIsGptLoading(false);
            chrome.runtime.onMessage.removeListener(listener);
          }
        }
      );
    });
  };

  const handleSummarize = () => {
    if (!activeModelId) {
      setError('请先在选项页面配置API和服务，并在此处选择一个模型。');
      return;
    }
    setError(null);
    setSummary('');
    setLoading(true);
    getContentFromPage(callApi);
  };

  const handleOpenInGpt = () => {
    setError(null);
    setIsGptLoading(true);
    getContentFromPage((content) => {
      navigator.clipboard.writeText(content).then(() => {
        message.success('页面内容已复制到剪贴板！');
        chrome.tabs.create({ url: 'https://chatgpt.com/?temporary-chat=true' });
        setIsGptLoading(false);
      }).catch(err => {
        setError('复制到剪贴板失败，请检查插件权限。');
        setIsGptLoading(false);
      });
    });
  };

  const callApi = async (content) => {
    const [endpointName, modelName] = activeModelId.split('::');
    const endpoint = endpoints.find(e => e.endpointName === endpointName);
    const model = endpoint?.models.find(m => m.name === modelName);

    if (!endpoint || !model) {
      setError('未找到有效的API配置，请检查设置。');
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(endpoint.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${endpoint.key}` },
        body: JSON.stringify({
          model: model.value,
          messages: [{ role: 'user', content: `请帮我总结和提炼以下网页内容，使其易于理解和阅读:\n\n${content}` }],
        }),
      });
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`${response.status}: ${errorText}`);
      }
      const data = await response.json();
      if (data.choices && data.choices[0] && data.choices[0].message) {
        setSummary(data.choices[0].message.content);
      } else {
        throw new Error('API返回数据格式不正确');
      }
    } catch (e) {
      setError(`API调用失败: ${e.message}`);
    } finally {
      setLoading(false);
    }
  };
  
  const handleApiChange = (newId) => {
    setActiveModelId(newId);
    chrome.storage.sync.set({ activeModelId: newId });
  };

  const openOptionsPage = () => {
    chrome.runtime.openOptionsPage();
  };

  return (
    <div className="popup-container">
      <Space direction="vertical" style={{ width: '100%' }}>
        <div className="header">
          <Typography.Title level={4} style={{ margin: 0 }}>智能网页提炼助手</Typography.Title>
          <Button icon={<SettingOutlined />} onClick={openOptionsPage} title="设置" />
        </div>
        
        <Select
          value={activeModelId}
          onChange={handleApiChange}
          style={{ width: '100%' }}
          placeholder="请选择一个模型"
          disabled={endpoints.length === 0}
        >
          {endpoints.map(endpoint => (
            <OptGroup label={endpoint.endpointName} key={endpoint.endpointName}>
              {endpoint.models.map(model => (
                <Option value={createModelId(endpoint.endpointName, model.name)} key={createModelId(endpoint.endpointName, model.name)}>
                  {model.name}
                </Option>
              ))}
            </OptGroup>
          ))}
        </Select>

        <div className="action-buttons">
          <Button type="primary" onClick={handleSummarize} loading={loading} block disabled={!activeModelId}>
            AI提炼内容
          </Button>
          <Button onClick={handleOpenInGpt} loading={isGptLoading} block icon={<ExportOutlined />}>
            复制并用ChatGPT打开
          </Button>
        </div>
        
        {error && <Alert message={error} type="error" showIcon />} 

        <Card title="AI提炼结果" size="small">
          <Spin spinning={loading}>
            <Paragraph className="summary-content">
              {summary || (endpoints.length > 0 ? '请点击按钮开始分析...' : '请先前往设置页面配置API...')}
            </Paragraph>
          </Spin>
        </Card>
      </Space>
    </div>
  );
}

export default Popup;
