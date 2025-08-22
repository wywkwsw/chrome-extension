import React, { useEffect, useState } from 'react';
import { Form, Input, Button, Layout, Typography, message, Card, Space, Divider } from 'antd';
import { MinusCircleOutlined, PlusOutlined } from '@ant-design/icons';
import './Options.css';

const { Content } = Layout;
const { Title, Text } = Typography;

function Options() {
  const [form] = Form.useForm();
  const [testing, setTesting] = useState({});

  useEffect(() => {
    chrome.storage.sync.get('apiEndpoints', (data) => {
      if (data.apiEndpoints) {
        form.setFieldsValue({ endpoints: data.apiEndpoints });
      }
    });
  }, [form]);

  const onFinish = (values) => {
    // Clean up data before saving
    const endpoints = (values.endpoints || []).filter(e => e && e.endpointName && e.url && e.key)
      .map(e => ({
        ...e,
        models: (e.models || []).filter(m => m && m.name && m.value)
      }));

    chrome.storage.sync.set({ apiEndpoints: endpoints }, () => {
      message.success('所有API服务已成功保存！');
    });
  };

  const handleTest = async (endpoint, endpointIndex) => {
    if (!endpoint || !endpoint.url || !endpoint.key) {
      message.error('请先填写该服务的地址和密钥。');
      return;
    }
    const firstModel = endpoint.models && endpoint.models[0];
    if (!firstModel || !firstModel.value) {
      message.error('请至少为此服务添加一个模型再进行测试。');
      return;
    }

    const testKey = `${endpointIndex}-0`;
    setTesting(prev => ({ ...prev, [testKey]: true }));

    try {
      const response = await fetch(endpoint.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${endpoint.key}` },
        body: JSON.stringify({ model: firstModel.value, messages: [{ role: 'user', content: 'Hello' }], max_tokens: 5 }),
      });
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`${response.status}: ${errorText}`);
      }
      await response.json();
      message.success(`服务 "${endpoint.endpointName}" (使用模型 ${firstModel.name}) 连接成功！`);
    } catch (error) {
      message.error(`服务 "${endpoint.endpointName}" 连接失败: ${error.message}`);
    } finally {
      setTesting(prev => ({ ...prev, [testKey]: false }));
    }
  };

  return (
    <Layout className="layout">
      <Content style={{ padding: '50px' }}>
        <div className="site-layout-content">
          <Title level={2}>API服务与模型设置</Title>
          <Form form={form} onFinish={onFinish} autoComplete="off">
            <Form.List name="endpoints">
              {(endpointFields, { add: addEndpoint, remove: removeEndpoint }) => (
                <>
                  {endpointFields.map((endpointField, endpointIndex) => (
                    <Card key={endpointField.key} className="endpoint-card">
                      <Title level={4} style={{ marginTop: 0 }}>API 服务 #{endpointIndex + 1}</Title>
                      <Form.Item {...endpointField} name={[endpointField.name, 'endpointName']} label="服务名称" rules={[{ required: true, message: '请输入服务名称' }]}>
                        <Input placeholder="例如: OpenAI, Groq, etc." />
                      </Form.Item>
                      <Form.Item {...endpointField} name={[endpointField.name, 'url']} label="API 地址" rules={[{ required: true, message: '请输入API地址' }]}>
                        <Input placeholder="例如: https://api.openai.com/v1/chat/completions" />
                      </Form.Item>
                      <Form.Item {...endpointField} name={[endpointField.name, 'key']} label="API 密钥" rules={[{ required: true, message: '请输入API密钥' }]}>
                        <Input.Password placeholder="API 密钥" />
                      </Form.Item>

                      <Divider>模型列表</Divider>

                      <Form.List name={[endpointField.name, 'models']}>
                        {(modelFields, { add: addModel, remove: removeModel }) => (
                          <>
                            {modelFields.map((modelField, modelIndex) => (
                              <Space key={modelField.key} className="model-row" align="baseline">
                                <Form.Item {...modelField} name={[modelField.name, 'name']} rules={[{ required: true, message: '请输入模型展示名' }]}>
                                  <Input placeholder="模型展示名 (e.g. GPT-4o)" />
                                </Form.Item>
                                <Form.Item {...modelField} name={[modelField.name, 'value']} rules={[{ required: true, message: '请输入模型API代号' }]}>
                                  <Input placeholder="模型API代号 (e.g. gpt-4o)" />
                                </Form.Item>
                                <MinusCircleOutlined onClick={() => removeModel(modelField.name)} />
                              </Space>
                            ))}
                            <Form.Item>
                              <Button type="dashed" onClick={() => addModel()} block icon={<PlusOutlined />}>
                                添加一个模型
                              </Button>
                            </Form.Item>
                          </>
                        )}
                      </Form.List>

                      <Divider />
                      <Space className="endpoint-actions">
                        <Button onClick={() => handleTest(form.getFieldValue('endpoints')[endpointIndex], endpointIndex)} loading={testing[`${endpointIndex}-0`]}>
                          测试此服务 (使用第一个模型)
                        </Button>
                        <Button onClick={() => removeEndpoint(endpointField.name)} danger>
                          删除此服务
                        </Button>
                      </Space>
                    </Card>
                  ))}
                  <Form.Item>
                    <Button type="dashed" onClick={() => addEndpoint()} block icon={<PlusOutlined />}>
                      新增一个API服务
                    </Button>
                  </Form.Item>
                </>
              )}
            </Form.List>
            <Form.Item style={{ marginTop: 24 }}>
              <Button type="primary" htmlType="submit" block>
                保存所有服务和模型
              </Button>
            </Form.Item>
          </Form>
        </div>
      </Content>
    </Layout>
  );
}

export default Options;
